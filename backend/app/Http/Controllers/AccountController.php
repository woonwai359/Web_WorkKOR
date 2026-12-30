<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Notifications\OtpCode;
use App\Support\Otp;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rules\Password as PasswordRule;

/** สมัครและเข้าสู่ระบบด้วยอีเมลกับรหัสผ่าน */
class AccountController extends Controller
{
    private const MESSAGES = [
        'email.email' => 'รูปแบบอีเมลไม่ถูกต้อง',
        'email.unique' => 'อีเมลนี้มีบัญชีแล้ว ให้เข้าสู่ระบบ หรือกดลืมรหัสผ่าน',
        'password.confirmed' => 'รหัสผ่านทั้งสองช่องไม่ตรงกัน',
        'password.min' => 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัว',
        'password.letters' => 'รหัสผ่านต้องมีตัวอักษร',
        'password.numbers' => 'รหัสผ่านต้องมีตัวเลข',
        'consent.accepted' => 'กรุณายอมรับเงื่อนไขการใช้งาน',
    ];

    public function register(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'confirmed', PasswordRule::min(8)->letters()->numbers()],
            'consent' => ['accepted'],
        ], self::MESSAGES);

        $user = User::create(['name' => $data['name'], 'email' => strtolower($data['email']), 'password' => $data['password']]);
        $user->forceFill(['terms_accepted_at' => now()])->save();

        Auth::login($user);
        $request->session()->regenerate();
        $this->sendSafely(fn () => $user->sendEmailVerificationNotification());

        return response()->json(['ok' => true], 201);
    }

    public function login(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email'], 'password' => ['required', 'string']]);

        if (! Auth::attempt(['email' => strtolower($data['email']), 'password' => $data['password']])) {
            return response()->json(['message' => 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'], 422);
        }
        $request->session()->regenerate();

        return ['ok' => true];
    }

    public function resendVerification(Request $request)
    {
        if (! $request->user()->hasVerifiedEmail()) {
            $request->user()->sendEmailVerificationNotification();
        }

        return ['ok' => true];
    }

    /** ลิงก์ในอีเมล: เปิดจากเครื่องไหนก็ได้ ตรวจด้วยลายเซ็นของลิงก์ */
    public function verify(int $id, string $hash)
    {
        $user = User::findOrFail($id);
        abort_unless(hash_equals(sha1($user->email), $hash), 403);
        $user->markEmailAsVerified();

        return redirect()->away(config('app.url').'/login?verified=1');
    }

    public function forgot(Request $request)
    {
        $email = strtolower($request->validate(['email' => ['required', 'email']])['email']);
        if ($user = User::where('email', $email)->first()) {
            $this->sendSafely(fn () => $user->notify(new OtpCode(Otp::issue('password:'.$user->id), 'ตั้งรหัสผ่านใหม่')));
        }

        // ตอบเหมือนกันเสมอ จะได้เดาไม่ได้ว่าอีเมลไหนมีบัญชี
        return ['message' => 'ถ้ามีบัญชีของอีเมลนี้ เราได้ส่งรหัส OTP ให้แล้ว'];
    }

    public function reset(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'code' => ['required', 'digits:6'],
            'password' => ['required', 'confirmed', PasswordRule::min(8)->letters()->numbers()],
        ], self::MESSAGES);
        $user = User::where('email', strtolower($data['email']))->first();

        if (! $user || ! Otp::consume('password:'.$user->id, $data['code'])) {
            return response()->json(['message' => 'รหัส OTP ไม่ถูกต้องหรือหมดอายุ'], 422);
        }

        // กรอก OTP จากอีเมลได้ แปลว่าเป็นเจ้าของอีเมล
        $user->forceFill(['password' => $data['password'], 'remember_token' => null, 'email_verified_at' => $user->email_verified_at ?? now()])->save();
        DB::table('sessions')->where('user_id', $user->id)->delete();

        return ['ok' => true];
    }

    // ส่งอีเมลไม่สำเร็จไม่ควรทำให้สมัครล้มเหลว ผู้ใช้กดส่งซ้ำได้
    private function sendSafely(callable $send): void
    {
        try {
            $send();
        } catch (\Throwable $e) {
            report($e);
        }
    }
}
