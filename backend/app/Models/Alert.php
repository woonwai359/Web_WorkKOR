<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Alert extends Model
{
    protected $guarded = [];

    /** แจ้งเตือนเรื่องยืนยันตัวตน: มีผลกับไฟเฉพาะช่วงที่ช่องถูกล็อก และปิดเองเมื่อจบการจอง */
    public const IDENTITY = ['ยืนยันตัวตนผิด 3 ครั้ง', 'เจ้าของปฏิเสธคำขอรับของ', 'มีคนขอรับของแทน รอเจ้าของอนุญาต'];

    /** ไม่สร้างซ้ำถ้าเรื่องเดิมของช่องเดิมยังค้างอยู่ */
    public static function raise(Locker $locker, ?int $userId, string $level, string $message): void
    {
        static::firstOrCreate(
            ['locker_id' => $locker->id, 'user_id' => $userId, 'message' => $message, 'resolved_at' => null],
            ['level' => $level],
        );
    }

    public function locker(): BelongsTo
    {
        return $this->belongsTo(Locker::class);
    }
}
