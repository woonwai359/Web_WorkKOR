<?php

namespace App\Http\Controllers;

use App\Models\Alert;
use App\Models\Booking;
use App\Models\Event;
use App\Models\Location;
use App\Models\Locker;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class AdminController extends Controller
{
    public function overview(Request $request)
    {
        $filter = $request->validate([
            'locker' => ['nullable', 'integer'],
            'location' => ['nullable', 'integer'],
            'user' => ['nullable', 'string', 'max:100'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
        ]);

        $name = fn (Locker $locker) => $locker->location->name.' · '.$locker->number;

        $active = Booking::whereNotNull('active_locker_id')->get()->keyBy('active_locker_id');
        $owners = User::whereKey($active->pluck('user_id'))->pluck('email', 'id');
        $events = Event::with(['locker.location', 'user'])->where('type', '!=', 'weight')
            ->when($filter['locker'] ?? null, fn ($q, $id) => $q->where('locker_id', $id))
            ->when($filter['location'] ?? null, fn ($q, $id) => $q->whereHas('locker', fn ($l) => $l->where('location_id', $id)))
            ->when($filter['user'] ?? null, fn ($q, $text) => $q->whereHas('user', fn ($u) => $u->where('email', 'like', "%{$text}%")))
            ->when($filter['from'] ?? null, fn ($q, $d) => $q->whereDate('created_at', '>=', $d))
            ->when($filter['to'] ?? null, fn ($q, $d) => $q->whereDate('created_at', '<=', $d))
            ->latest('id')->limit(200)->get();

        $lights = Locker::lights();

        $seen = Cache::get('device_seen');

        return [
            'device' => ['seen' => $seen, 'online' => $seen && now()->subSeconds(30)->lt($seen)],
            'locations' => Location::orderBy('id')->get(['id', 'name', 'address', 'latitude', 'longitude', 'price_per_hour']),
            'lockers' => Locker::with('location')->orderBy('id')->get()->map(fn (Locker $l) => [
                'id' => $l->id, 'name' => $name($l), 'status' => $l->status, 'light' => $lights[$l->id],
                'door_closed' => $l->door_closed, 'weight' => $l->weight_grams,
                'user' => $owners[$active[$l->id]->user_id ?? 0] ?? null,
                'started_at' => ($active[$l->id] ?? null)?->started_at->toIso8601String(),
                'overdue' => (bool) ($active[$l->id] ?? null)?->expires_at->isPast(),
            ]),
            'alerts' => Alert::with('locker.location')->orderByRaw('resolved_at is not null')->latest('id')->limit(100)->get()->map(fn (Alert $a) => [
                'id' => $a->id, 'locker' => $name($a->locker), 'message' => $a->message,
                'level' => $a->level, 'acknowledged' => $a->acknowledged_at !== null,
                'at' => $a->created_at->toIso8601String(), 'resolved' => $a->resolved_at !== null,
            ]),
            'events' => $events->map(fn (Event $e) => [
                'id' => $e->id, 'at' => $e->created_at->toIso8601String(), 'locker' => $name($e->locker),
                'user' => $e->user?->email, 'type' => $e->type, 'reason' => $e->data['reason'] ?? null,
            ]),
        ];
    }

    public function alert(Request $request, Alert $alert)
    {
        $action = $request->validate(['action' => ['required', 'in:acknowledge,resolve']])['action'];
        $alert->update([$action === 'resolve' ? 'resolved_at' : 'acknowledged_at' => now()]);

        return ['ok' => true];
    }

    /** เปิดฉุกเฉิน: ยืนยันตัวแอดมินซ้ำ (รหัสผ่านหรือใบหน้า) บันทึกเหตุผล แจ้งเจ้าของ และปิดการจอง */
    public function open(Request $request, Locker $locker)
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:200'],
            'password' => ['required_without:descriptor', 'string'],
            'descriptor' => ['required_without:password', 'array', 'size:128'],
            'descriptor.*' => ['numeric', 'between:-2,2'],
        ]);
        $admin = $request->user();

        if (isset($data['password'])) {
            if (! $admin->password || ! Hash::check($data['password'], $admin->password)) {
                return response()->json(['message' => 'รหัสผ่านไม่ถูกต้อง'], 422);
            }
        } elseif (! $admin->faceMatches($data['descriptor'])) {
            return response()->json(['message' => 'ใบหน้าผู้ดูแลไม่ตรง'], 422);
        }

        DB::transaction(function () use ($request, $locker, $data) {
            $booking = Booking::with('locker')->where('active_locker_id', $locker->id)->first();
            $locker->refresh()->requestOpen();
            if ($booking) {
                $booking->finish();
                Alert::raise($locker, $booking->user_id, 'warning', 'ผู้ดูแลเปิดช่องของคุณ: '.$data['reason']);
            }
            Event::record($locker, $request->user(), 'admin_open', ['reason' => $data['reason']]);
        });

        return ['ok' => true];
    }

    public function createLocation(Request $request)
    {
        Location::create($this->locationData($request));

        return response()->json(['ok' => true], 201);
    }

    public function updateLocation(Request $request, Location $location)
    {
        $location->update($this->locationData($request, $location));

        return ['ok' => true];
    }

    public function addLocker(Request $request, Location $location)
    {
        // เลขช่องต้องไม่ซ้ำกันทั้งระบบ เพราะตู้ ESP32 อ้างช่องด้วยเลขนี้
        $data = $request->validate(['number' => ['required', 'string', 'max:10', 'unique:lockers,number']]);
        $location->lockers()->create($data);

        return response()->json(['ok' => true], 201);
    }

    /** ลบได้เฉพาะช่องที่ไม่เคยถูกใช้ ช่องที่มีประวัติให้ปิดซ่อมแทน */
    public function deleteLocker(Locker $locker)
    {
        if (Booking::where('locker_id', $locker->id)->exists() || Event::where('locker_id', $locker->id)->exists() || Alert::where('locker_id', $locker->id)->exists()) {
            return response()->json(['message' => 'ช่องนี้มีประวัติการใช้งาน ให้ตั้งเป็นปิดซ่อมแทน'], 409);
        }
        $locker->delete();

        return ['ok' => true];
    }

    private function locationData(Request $request, ?Location $location = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('locations')->ignore($location)],
            'address' => ['required', 'string', 'max:200'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
        ]);
    }

    public function deleteLocation(Location $location)
    {
        if ($location->lockers()->exists()) {
            return response()->json(['message' => 'ลบช่องในจุดนี้ให้หมดก่อน'], 409);
        }
        $location->delete();

        return ['ok' => true];
    }

    public function users()
    {
        $active = Booking::with('locker')->whereNotNull('active_user_id')->get()->keyBy('active_user_id');

        return [
            'users' => User::orderBy('id')->get()->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'role' => $u->role,
                'verified' => $u->email_verified_at !== null,
                'google' => $u->google_id !== null,
                'has_face' => $u->face_descriptor !== null,
                'locker' => ($active[$u->id] ?? null)?->locker->number,
                'joined' => $u->created_at->toIso8601String(),
            ]),
        ];
    }

    public function role(Request $request, User $user)
    {
        $role = $request->validate(['role' => ['required', 'in:user,admin']])['role'];

        // กันลดสิทธิ์ตัวเองจนไม่เหลือผู้ดูแล
        if ($user->is($request->user())) {
            return response()->json(['message' => 'เปลี่ยนสิทธิ์ของตัวเองไม่ได้'], 409);
        }
        $user->forceFill(['role' => $role])->save();

        return ['ok' => true];
    }

    public function price(Request $request, Location $location)
    {
        $location->update($request->validate(['price_per_hour' => ['required', 'integer', 'between:0,1000']]));

        return ['ok' => true];
    }

    /** สลับปิดซ่อม / พร้อมใช้ เฉพาะช่องที่ไม่มีของฝาก */
    public function maintenance(Request $request, Locker $locker)
    {
        if (Booking::where('active_locker_id', $locker->id)->exists()) {
            return response()->json(['message' => 'ช่องนี้มีของฝากอยู่'], 409);
        }

        $locker->update(['status' => $locker->status === 'out_of_service' ? 'available' : 'out_of_service']);
        Event::record($locker, $request->user(), 'maintenance');

        return ['ok' => true];
    }
}
