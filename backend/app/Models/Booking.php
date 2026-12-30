<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Booking extends Model
{
    protected $guarded = [];

    protected $hidden = ['pin_hash'];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'expires_at' => 'datetime',
            'ended_at' => 'datetime',
            'locked_until' => 'datetime',
        ];
    }

    public function locker(): BelongsTo
    {
        return $this->belongsTo(Locker::class);
    }

    /** ปิดการจอง คืนช่อง และปล่อยสิทธิ์ "คนละ 1 ช่อง" */
    public function finish(): void
    {
        $this->update(['ended_at' => now(), 'weight_out_grams' => $this->locker->weight_grams, 'active_user_id' => null, 'active_locker_id' => null]);
        $this->locker->update(['status' => 'available']);
        // เจ้าของรับของได้แล้ว เรื่องยืนยันตัวตนถือว่าจบ ส่วนการงัดหรือน้ำหนักหายยังค้างให้ผู้ดูแลตรวจ
        Alert::where('locker_id', $this->locker_id)->whereIn('message', Alert::IDENTITY)->whereNull('resolved_at')->update(['resolved_at' => now()]);
        Approval::where('booking_id', $this->id)->update(['photo' => null]);
    }
}
