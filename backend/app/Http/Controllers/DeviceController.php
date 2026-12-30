<?php

namespace App\Http\Controllers;

use App\Models\Alert;
use App\Models\Booking;
use App\Models\Event;
use App\Models\Locker;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/** API ของตู้ ESP32 ส่งคีย์ประจำเครื่องใน header X-Device-Key */
class DeviceController extends Controller
{
    public function commands(Request $request)
    {
        $this->authorizeDevice($request);

        $pending = Locker::whereNotNull('open_requested_at')->get();
        // คำสั่งเก่าเกิน 1 นาทีถือว่าหมดอายุ กันตู้เปิดเองภายหลัง
        $open = $pending->filter(fn (Locker $l) => now()->subMinute()->lt($l->open_requested_at))->pluck('number')->values();
        Locker::whereKey($pending->modelKeys())->update(['open_requested_at' => null]);

        $lights = Locker::lights();

        return [
            'open' => $open,
            // green | red | blue | yellow | alarm (แดงกะพริบ + เสียง) | off
            'lights' => Locker::orderBy('id')->get()->mapWithKeys(fn (Locker $l) => [$l->number => $lights[$l->id]]),
        ];
    }

    public function status(Request $request)
    {
        $this->authorizeDevice($request);
        $data = $request->validate([
            'locker' => ['required', 'string', 'exists:lockers,number'],
            'door_closed' => ['required', 'boolean'],
            'weight_grams' => ['required', 'integer', 'between:-100,100000'],
            'tamper' => ['boolean'],
        ]);

        $locker = Locker::where('number', $data['locker'])->firstOrFail();
        $booking = Booking::where('active_locker_id', $locker->id)->first();
        $weight = max(0, $data['weight_grams']);
        $closed = (bool) $data['door_closed'];
        $commanded = $locker->commanded_at && now()->subMinutes(2)->lt($locker->commanded_at);
        $owner = $booking?->user_id;
        $locker->update(['door_closed' => $closed, 'weight_grams' => $weight]);

        if ($closed) {
            Alert::where('locker_id', $locker->id)->where('message', 'ประตูปิดไม่สนิท')->whereNull('resolved_at')->update(['resolved_at' => now()]);
        }

        if (($data['tamper'] ?? false) || (! $closed && ! $commanded)) {
            Alert::raise($locker, $owner, 'urgent', 'ตู้ถูกเปิดหรืองัดโดยไม่มีคำสั่ง');
        } elseif (! $closed && now()->subSeconds(30)->gt($locker->commanded_at)) {
            Alert::raise($locker, $owner, 'warning', 'ประตูปิดไม่สนิท');
        }

        if ($closed && $booking) {
            if ($booking->weight_in_grams === null && $weight > 20) {
                $booking->update(['weight_in_grams' => $weight]);
            }
            if ($booking->weight_in_grams === null) {
                Alert::raise($locker, $owner, 'warning', 'ปิดประตูแล้วแต่ไม่พบของในตู้');
            } elseif ($weight < $booking->weight_in_grams - 50 && ! $commanded) {
                Alert::raise($locker, $owner, 'urgent', 'น้ำหนักหายโดยไม่มีการเปิดตู้');
            }

            $previous = Event::where('type', 'weight')->where('data->booking_id', $booking->id)->latest('id')->first();
            if (! $previous || abs($previous->data['grams'] - $weight) >= 10) {
                Event::record($locker, null, 'weight', ['booking_id' => $booking->id, 'grams' => $weight]);
            }
        } elseif ($closed && $weight > 50) {
            $last = Booking::where('locker_id', $locker->id)->latest('id')->first();
            Alert::raise($locker, $last?->user_id, 'warning', 'อาจมีของลืมไว้ในตู้');
        }

        return ['ok' => true];
    }

    private function authorizeDevice(Request $request): void
    {
        $key = (string) config('services.device.key');
        abort_if($key === '' || ! hash_equals($key, (string) $request->header('X-Device-Key')), 401);
        Cache::put('device_seen', now()->toIso8601String());
    }
}
