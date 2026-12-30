<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Locker extends Model
{
    protected $guarded = [];

    /**
     * สีไฟของทุกช่อง ใช้กฎเดียวกันทั้งบนเว็บและที่ตู้
     * alarm = แดงกะพริบ+เสียง, yellow = มีปัญหาเล็กน้อย, blue = กำลังยืนยันตัวตน,
     * red = มีคนใช้, green = ว่าง, off = ปิดซ่อม
     *
     * @return array<int, string> locker id => สี
     */
    public static function lights(): array
    {
        // พ้นเวลาล็อกแล้ว ไม่ต้องกะพริบต่อ (รายการยังอยู่ให้ผู้ดูแลเห็น)
        $locked = Booking::whereNotNull('active_locker_id')->where('locked_until', '>', now())->pluck('locker_id');
        $alerts = Alert::whereNull('resolved_at')->get()
            ->reject(fn (Alert $a) => $a->level === 'urgent' && in_array($a->message, Alert::IDENTITY, true) && ! $locked->contains($a->locker_id))
            ->groupBy('locker_id');
        $waiting = Booking::whereIn('id', Approval::where('status', 'pending')->get()->filter->isWaiting()->pluck('booking_id'))->pluck('locker_id');

        return static::orderBy('id')->get()->mapWithKeys(fn (Locker $l) => [$l->id => match (true) {
            (bool) $alerts->get($l->id)?->contains('level', 'urgent') => 'alarm',
            $waiting->contains($l->id) || ($l->verifying_until && now()->lt($l->verifying_until)) => 'blue',
            (bool) $alerts->get($l->id)?->contains('level', 'warning') => 'yellow',
            $l->status === 'available' => 'green',
            $l->status === 'out_of_service' => 'off',
            default => 'red',
        }])->all();
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    /** สั่งให้ตู้เปิด ESP32 จะมารับคำสั่งที่ /api/device/commands */
    public function requestOpen(): void
    {
        $this->update(['open_requested_at' => now(), 'commanded_at' => now()]);
    }
}
