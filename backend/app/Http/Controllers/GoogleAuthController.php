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
    public function redirect()
    {
        if (! config('services.google.client_id') || ! config('services.google.client_secret')) {
            return $this->home('?login_error=not_configured');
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

        $user = User::updateOrCreate(
            ['google_id' => $google->getId()],
            [
                'name' => $google->getName() ?: $google->getEmail(),
                'email' => $google->getEmail(),
                'avatar' => $google->getAvatar(),
            ],
        );

        Auth::login($user);
        $request->session()->regenerate();

        return $this->home();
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
