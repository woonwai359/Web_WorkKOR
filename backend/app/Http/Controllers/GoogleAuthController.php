<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Socialite\Facades\Socialite;
use Throwable;

class GoogleAuthController extends Controller
{
    public function redirect(Request $request)
    {
        if (! config('services.google.client_id') || ! config('services.google.client_secret')) {
            return $this->home('?login_error=not_configured');
        }

        // ล็อกอินจากหน้าแอดมิน ให้กลับไปหน้าแอดมิน
        if ($request->query('next') === 'admin') {
            $request->session()->put('after_login', 'admin');
        }

        if ($request->boolean('consent')) {
            $request->session()->put('terms_accepted', true);
        }

        return Socialite::driver('google')->redirect();
    }

    public function callback(Request $request): RedirectResponse
    {
        try {
            $google = Socialite::driver('google')->user();
        } catch (Throwable $e) {
            report($e);

            return $this->home('?login_error=failed');
        }

        if (($google->user['email_verified'] ?? false) !== true) {
            return $this->home('?login_error=failed');
        }

        // ผูกบัญชีด้วยอีเมล: Google ยืนยันแล้วว่าเป็นเจ้าของอีเมลนี้
        $email = strtolower($google->getEmail());
        $user = User::where('google_id', $google->getId())->first() ?? User::where('email', $email)->first();
        $consented = (bool) $request->session()->pull('terms_accepted');

        if (! $user && ! $consented) {
            return $this->home('login?login_error=need_consent');
        }
        $user ??= new User(['email' => $email]);

        // บัญชีอีเมลที่ยังไม่ยืนยัน อาจมีคนอื่นสมัครดักไว้ จึงทิ้งรหัสผ่านและใบหน้าเดิม
        if ($user->exists && ! $user->hasVerifiedEmail()) {
            $user->forceFill(['password' => null, 'face_descriptor' => null, 'face_consented_at' => null]);
        }

        $user->google_id = $google->getId();
        if (! str_starts_with((string) $user->avatar, 'cute:')) {
            $user->avatar = $google->getAvatar();
        }
        $user->name ??= $google->getName() ?: $email;
        $user->forceFill([
            'email_verified_at' => $user->email_verified_at ?? now(),
            'terms_accepted_at' => $consented ? now() : $user->terms_accepted_at,
        ])->save();

        Auth::login($user);
        $request->session()->regenerate();

        return $this->home($request->session()->pull('after_login', 'me'));
    }

    public function logout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    private function home(string $query = ''): RedirectResponse
    {
        return redirect()->away(config('app.url').'/'.$query);
    }
}
