<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

// role, ข้อมูลใบหน้า และสถานะยืนยันอีเมล ไม่อยู่ใน Fillable โดยตั้งใจ
#[Fillable(['name', 'email', 'password', 'google_id', 'avatar'])]
#[Hidden(['password', 'google_id', 'remember_token', 'face_descriptor'])]
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    protected function casts(): array
    {
        return ['face_descriptor' => 'encrypted:array', 'password' => 'hashed', 'email_verified_at' => 'datetime'];
    }

    /** เทียบระยะห่างของตัวเลขใบหน้า 128 ค่า ยิ่งน้อยยิ่งเหมือน */
    public function faceMatches(array $descriptor): bool
    {
        if (! $this->face_descriptor) {
            return false;
        }

        $sum = 0;
        foreach ($this->face_descriptor as $i => $value) {
            $sum += ($value - $descriptor[$i]) ** 2;
        }

        return sqrt($sum) < 0.5;
    }
}
