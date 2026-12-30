<?php

use App\Models\User;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// php artisan user:admin someone@gmail.com
Artisan::command('user:admin {email}', function (string $email) {
    $count = User::where('email', $email)->update(['role' => 'admin']);
    $this->info($count ? "ตั้ง {$email} เป็นผู้ดูแลแล้ว" : 'ไม่พบผู้ใช้ ให้ล็อกอินด้วย Google หนึ่งครั้งก่อน');
});
