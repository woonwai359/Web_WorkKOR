<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;

/** รหัส OTP 6 หลัก เก็บเป็น hash ใช้ได้ครั้งเดียว กรอกผิดเกิน 5 ครั้งต้องขอใหม่ */
class Otp
{
    public const MINUTES = 10;

    private const MAX_TRIES = 5;

    public static function issue(string $key): string
    {
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        Cache::put("otp:{$key}", ['hash' => hash('sha256', $code), 'tries' => 0, 'until' => now()->addMinutes(self::MINUTES)], now()->addMinutes(self::MINUTES));

        return $code;
    }

    /** ถูกต้องแล้วลบทิ้งทันที */
    public static function consume(string $key, string $code): bool
    {
        $saved = Cache::get("otp:{$key}");
        if (! $saved) {
            return false;
        }

        if (hash_equals($saved['hash'], hash('sha256', $code))) {
            Cache::forget("otp:{$key}");

            return true;
        }

        if (++$saved['tries'] >= self::MAX_TRIES) {
            Cache::forget("otp:{$key}");
        } else {
            Cache::put("otp:{$key}", $saved, $saved['until']);
        }

        return false;
    }
}
