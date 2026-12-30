<?php

namespace App\Providers;

use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Facades\Gate;

use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::define('admin', fn (User $user) => $user->role === 'admin' && $user->hasVerifiedEmail());

        // ลิงก์ในอีเมลต้องชี้มาที่โดเมนของหน้าเว็บ (APP_URL) ไม่ใช่โดเมนภายในของ backend
        VerifyEmail::createUrlUsing(fn (User $user) => config('app.url').URL::temporarySignedRoute(
            'verification.verify', now()->addHour(), ['id' => $user->id, 'hash' => sha1($user->email)], absolute: false,
        ));

        VerifyEmail::toMailUsing(fn (User $user, string $url) => (new MailMessage)
            ->subject('ยืนยันอีเมล Smart Locker')
            ->line('กดปุ่มด้านล่างเพื่อยืนยันอีเมลของคุณ')
            ->action('ยืนยันอีเมล', $url)
            ->line('ถ้าคุณไม่ได้สมัคร ไม่ต้องทำอะไร'));
    }
}
