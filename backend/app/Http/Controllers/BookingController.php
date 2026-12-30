<?php

namespace App\Http\Controllers;

use App\Models\Alert;
use App\Models\Approval;
use App\Models\Booking;
use App\Models\Event;
use App\Models\Locker;
use Closure;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class BookingController extends Controller
{
    private const HOURS = 24;

    private const MAX_ATTEMPTS = 3;

    private const LOCK_MINUTES = 5;

    private const FACE_RULES = [
        'descriptor' => ['required', 'array', 'size:128'],
        'descriptor.*' => ['numeric', 'between:-2,2'],
    ];

    public function show(Request $request)
    {
        $booking = Booking::with('locker.location')->where('active_user_id', $request->user()->id)->first();
        $events = Event::with('locker')->where('user_id', $request->user()->id)->latest('id')->limit(10)->get();

        $alerts = Alert::with('locker')->where('user_id', $request->user()->id)->where('created_at', '>', now()->subDays(7))->latest('id')->limit(10)->get();
        $approvals = $booking
            ? Approval::where('booking_id', $booking->id)->where('status', 'pending')->latest('id')->get()->filter->isWaiting()->values()
            : collect();
        // ค่าน้ำหนักระหว่างฝากของการจองล่าสุด (ใช้ทำใบเสร็จน้ำหนัก)
        $last = $booking ?? Booking::with('locker')->where('user_id', $request->user()->id)->latest('id')->first();
        $readings = $last ? Event::where('type', 'weight')->where('data->booking_id', $last->id)->orderBy('id')->get()->map(fn (Event $e) => $e->data['grams']) : collect();

        return [
            'alerts' => $alerts->map(fn (Alert $a) => ['id' => $a->id, 'locker' => $a->locker->number, 'message' => $a->message, 'at' => $a->created_at->toIso8601String()]),
            'approvals' => $approvals->map(fn (Approval $a) => ['id' => $a->id, 'photo' => $a->photo, 'at' => $a->created_at->toIso8601String()]),
            'receipt' => $last && $last->weight_in_grams !== null ? [
                'locker' => $last->locker->number,
                'in' => $last->weight_in_grams,
                'out' => $last->weight_out_grams,
                'readings' => $readings,
            ] : null,
            'booking' => $booking ? [
                'locker' => $booking->locker->number,
                'location' => $booking->locker->location->name,
                'started_at' => $booking->started_at->toIso8601String(),
                'expires_at' => $booking->expires_at->toIso8601String(),
                'door_closed' => $booking->locker->door_closed,
                'weight' => $booking->locker->weight_grams,
                'locked_until' => $booking->locked_until?->isFuture() ? $booking->locked_until->toIso8601String() : null,
            ] : null,
            'events' => $events->map(fn (Event $e) => [
                'id' => $e->id,
                'type' => $e->type,
                'locker' => $e->locker->number,
                'at' => $e->created_at->toIso8601String(),
            ]),
        ];
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'locker_id' => ['required', 'integer', 'exists:lockers,id'],
            'pin' => ['required', 'digits_between:4,6'],
            // ผู้ใช้เลือกเองว่าจะฝากกี่ชั่วโมง บังคับเลือก
            'hours' => ['required', 'integer', 'between:1,'.self::HOURS],
        ]);
        $user = $request->user();

        if (! $user->face_descriptor) {
            return $this->fail('กรุณาลงทะเบียนใบหน้าก่อนฝากของ', 409);
        }

        try {
            return DB::transaction(function () use ($data, $user) {
                if (Booking::where('active_user_id', $user->id)->exists()) {
                    return $this->fail('คุณมีช่องที่ฝากอยู่แล้ว จองได้คนละ 1 ช่อง', 409);
                }

                $locker = Locker::lockForUpdate()->findOrFail($data['locker_id']);
                $amount = $locker->location->price_per_hour * $data['hours'];
                if ($locker->status !== 'available') {
                    return $this->fail('ช่องนี้ไม่ว่างแล้ว กรุณาเลือกช่องอื่น', 409);
                }

                Booking::create([
                    'user_id' => $user->id,
                    'locker_id' => $locker->id,
                    'active_user_id' => $user->id,
                    'active_locker_id' => $locker->id,
                    'pin_hash' => Hash::make($data['pin']),
                    'amount' => $amount, // ยังไม่เรียกเก็บจริง
                    'started_at' => now(),
                    'expires_at' => now()->addHours((int) $data['hours']),
                ]);
                $locker->update(['status' => 'occupied']);
                $locker->requestOpen();
                Event::record($locker, $user, 'deposit');

                return response()->json(['locker' => $locker->number], 201);
            });
        } catch (UniqueConstraintViolationException) {
            return $this->fail('ช่องนี้ถูกจองไปแล้ว กรุณาเลือกใหม่', 409);
        }
    }

    public function retrieve(Request $request)
    {
        $data = $request->validate(['pin' => ['required', 'digits_between:4,6'], ...self::FACE_RULES]);

        return $this->withActiveBooking($request, function (Booking $booking) use ($data, $request) {
            $user = $request->user();

            if (! Hash::check($data['pin'], $booking->pin_hash)) {
                return $this->wrong($booking, $request, 'pin_failed', 'PIN ไม่ถูกต้อง');
            }
            if (! $user->faceMatches($data['descriptor'])) {
                return $this->wrong($booking, $request, 'face_failed', 'ใบหน้าไม่ตรงกับที่ลงทะเบียน');
            }

            $booking->locker->requestOpen();
            $booking->finish();
            Event::record($booking->locker, $user, 'retrieve');

            return ['locker' => $booking->locker->number];
        });
    }

    /** ผู้ใช้เริ่มสแกนหน้า ให้ไฟช่องเป็นสีน้ำเงินชั่วครู่ */
    public function verifying(Request $request)
    {
        Booking::with('locker')->where('active_user_id', $request->user()->id)->first()?->locker
            ->update(['verifying_until' => now()->addSeconds(30)]);

        return ['ok' => true];
    }

    /** ลืม PIN: ยืนยันด้วยใบหน้าแล้วตั้งใหม่ */
    public function resetPin(Request $request)
    {
        $data = $request->validate(['pin' => ['required', 'digits_between:4,6'], ...self::FACE_RULES]);

        return $this->withActiveBooking($request, function (Booking $booking) use ($data, $request) {
            if (! $request->user()->faceMatches($data['descriptor'])) {
                return $this->wrong($booking, $request, 'face_failed', 'ใบหน้าไม่ตรงกับที่ลงทะเบียน');
            }

            $booking->update(['pin_hash' => Hash::make($data['pin']), 'failed_attempts' => 0]);
            Event::record($booking->locker, $request->user(), 'pin_reset');

            return ['ok' => true];
        });
    }

    /** คนอื่นมารับแทน: PIN ถูกแต่หน้าไม่ตรง ให้เจ้าของตัดสินใจ */
    public function requestApproval(Request $request)
    {
        $data = $request->validate([
            'locker_id' => ['required', 'integer', 'exists:lockers,id'],
            'pin' => ['required', 'digits_between:4,6'],
            'photo' => ['required', 'string', 'starts_with:data:image/jpeg;base64,', 'max:200000'],
        ]);

        return DB::transaction(function () use ($data, $request) {
            $booking = Booking::with('locker')->where('active_locker_id', $data['locker_id'])->lockForUpdate()->first();

            if (! $booking || $booking->user_id === $request->user()->id) {
                return $this->fail('ไม่พบของฝากของผู้อื่นในช่องนี้', 404);
            }
            if ($booking->locked_until?->isFuture()) {
                return $this->fail('ช่องถูกล็อกชั่วคราว กรุณาลองใหม่ภายหลัง', 423);
            }
            if (! Hash::check($data['pin'], $booking->pin_hash)) {
                return $this->wrong($booking, $request, 'pin_failed', 'PIN ไม่ถูกต้อง');
            }

            Approval::where('booking_id', $booking->id)->where('requester_id', $request->user()->id)->delete();
            $approval = Approval::create(['booking_id' => $booking->id, 'requester_id' => $request->user()->id, 'photo' => $data['photo']]);
            Alert::raise($booking->locker, $booking->user_id, 'warning', 'มีคนขอรับของแทน รอเจ้าของอนุญาต');
            Event::record($booking->locker, $request->user(), 'approval_requested');

            return response()->json(['id' => $approval->id], 201);
        });
    }

    public function approvalStatus(Request $request, Approval $approval)
    {
        abort_unless($approval->requester_id === $request->user()->id, 404);

        return ['status' => $approval->status === 'pending' && ! $approval->isWaiting() ? 'expired' : $approval->status];
    }

    public function decide(Request $request, Approval $approval)
    {
        $allow = $request->validate(['allow' => ['required', 'boolean']])['allow'];

        return $this->withActiveBooking($request, function (Booking $booking) use ($approval, $request, $allow) {
            if ($approval->booking_id !== $booking->id || ! $approval->isWaiting()) {
                return $this->fail('คำขอนี้หมดอายุแล้ว', 404);
            }

            $approval->update(['status' => $allow ? 'allowed' : 'denied', 'photo' => null]);
            Alert::where('locker_id', $booking->locker_id)->where('message', 'มีคนขอรับของแทน รอเจ้าของอนุญาต')->update(['resolved_at' => now()]);
            Event::record($booking->locker, $request->user(), $allow ? 'approval_allowed' : 'approval_denied');

            if ($allow) {
                $booking->locker->requestOpen();
                $booking->finish();
            } else {
                $booking->update(['locked_until' => now()->addMinutes(self::LOCK_MINUTES)]);
                Alert::raise($booking->locker, $booking->user_id, 'urgent', 'เจ้าของปฏิเสธคำขอรับของ');
            }

            return ['ok' => true];
        });
    }

    /** ตรวจ PIN ก่อนให้สแกนหน้า ผิดแล้วนับรวมกับการล็อก 3 ครั้ง */
    public function checkPin(Request $request)
    {
        $pin = $request->validate(['pin' => ['required', 'digits_between:4,6']])['pin'];

        return $this->withActiveBooking($request, fn (Booking $booking) => Hash::check($pin, $booking->pin_hash)
            ? ['ok' => true]
            : $this->wrong($booking, $request, 'pin_failed', 'PIN ไม่ถูกต้อง'));
    }

    /** เหมือนกัน สำหรับคนมารับของแทน */
    public function checkOtherPin(Request $request)
    {
        $data = $request->validate(['locker_id' => ['required', 'integer'], 'pin' => ['required', 'digits_between:4,6']]);

        return DB::transaction(function () use ($data, $request) {
            $booking = Booking::with('locker')->where('active_locker_id', $data['locker_id'])->lockForUpdate()->first();

            if (! $booking || $booking->user_id === $request->user()->id) {
                return $this->fail('ไม่พบของฝากของผู้อื่นในช่องนี้', 404);
            }
            if ($booking->locked_until?->isFuture()) {
                return $this->fail('ช่องถูกล็อกชั่วคราว กรุณาลองใหม่ภายหลัง', 423);
            }

            return Hash::check($data['pin'], $booking->pin_hash) ? ['ok' => true] : $this->wrong($booking, $request, 'pin_failed', 'PIN ไม่ถูกต้อง');
        });
    }

    private function withActiveBooking(Request $request, Closure $action)
    {
        return DB::transaction(function () use ($request, $action) {
            $booking = Booking::with('locker')->where('active_user_id', $request->user()->id)->lockForUpdate()->first();

            if (! $booking) {
                return $this->fail('คุณไม่มีช่องที่ฝากอยู่', 404);
            }
            if ($booking->locked_until?->isFuture()) {
                return $this->fail('ช่องถูกล็อกชั่วคราว กรุณาลองใหม่ภายหลัง', 423);
            }

            $booking->locker->update(['verifying_until' => null]);

            return $action($booking);
        });
    }

    private function wrong(Booking $booking, Request $request, string $type, string $message)
    {
        $attempts = $booking->failed_attempts + 1;
        Event::record($booking->locker, $request->user(), $type);

        if ($attempts < self::MAX_ATTEMPTS) {
            $booking->update(['failed_attempts' => $attempts]);

            return $this->fail($message.' เหลืออีก '.(self::MAX_ATTEMPTS - $attempts).' ครั้ง', 422);
        }

        $booking->update(['failed_attempts' => 0, 'locked_until' => now()->addMinutes(self::LOCK_MINUTES)]);
        Alert::create([
            'locker_id' => $booking->locker_id,
            'user_id' => $booking->user_id,
            'level' => 'urgent',
            'message' => 'ยืนยันตัวตนผิด '.self::MAX_ATTEMPTS.' ครั้ง',
        ]);

        return $this->fail('ยืนยันผิดครบ '.self::MAX_ATTEMPTS.' ครั้ง ล็อกช่อง '.self::LOCK_MINUTES.' นาที', 423);
    }

    private function fail(string $message, int $status)
    {
        return response()->json(['message' => $message], $status);
    }
}
