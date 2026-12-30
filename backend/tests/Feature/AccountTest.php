<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\OtpCode;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;
use Tests\TestCase;

class AccountTest extends TestCase
{
    use RefreshDatabase;

    private array $form = ['name' => 'Test', 'email' => 'a@example.test', 'password' => 'secret123', 'password_confirmation' => 'secret123', 'consent' => true];

    public function test_register_must_verify_email_before_using_lockers(): void
    {
        Notification::fake();
        $this->postJson('/api/register', $this->form)->assertCreated();
        $user = User::firstOrFail();
        $this->getJson('/api/booking')->assertForbidden();

        Notification::assertSentTo($user, VerifyEmail::class, function (VerifyEmail $mail) use ($user) {
            $url = $mail->toMail($user)->actionUrl;
            $this->assertStringStartsWith(config('app.url').'/api/email/verify/', $url);
            $this->get(substr($url, strlen(config('app.url'))))->assertRedirect(config('app.url').'/login?verified=1');

            return true;
        });
        $this->assertTrue($user->refresh()->hasVerifiedEmail());
        $this->actingAs($user)->getJson('/api/booking')->assertOk();
    }

    public function test_login_and_password_reset(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'a@example.test', 'password' => 'secret123']);

        $this->postJson('/api/login', ['email' => 'a@example.test', 'password' => 'wrong'])->assertStatus(422);
        $this->postJson('/api/password/forgot', ['email' => 'a@example.test'])->assertOk();

        $code = '';
        Notification::assertSentTo($user, OtpCode::class, function (OtpCode $mail) use (&$code) {
            $code = $mail->code;

            return true;
        });
        $new = ['email' => 'a@example.test', 'password' => 'newpass123', 'password_confirmation' => 'newpass123'];
        $this->postJson('/api/password/reset', [...$new, 'code' => $code === '000000' ? '111111' : '000000'])->assertStatus(422);
        $this->postJson('/api/password/reset', [...$new, 'code' => $code])->assertOk();
        $this->postJson('/api/password/reset', [...$new, 'code' => $code])->assertStatus(422);
        $this->postJson('/api/login', ['email' => 'a@example.test', 'password' => 'newpass123'])->assertOk();
        $this->assertAuthenticatedAs($user);
    }

    public function test_google_links_by_email_and_drops_an_unverified_password(): void
    {
        $user = User::factory()->create(['email' => 'a@example.test', 'google_id' => null, 'password' => 'squatter1', 'email_verified_at' => null]);

        $google = (new GoogleUser)->setRaw(['email_verified' => true])->map(['id' => 'g-1', 'name' => 'Real', 'email' => 'a@example.test']);
        Socialite::shouldReceive('driver->user')->andReturn($google);
        $this->get('/api/auth/google/callback')->assertRedirect(config('app.url').'/me');

        $this->assertSame(1, User::count());
        $user->refresh();
        $this->assertSame('g-1', $user->google_id);
        $this->assertNull($user->password);
        $this->assertTrue($user->hasVerifiedEmail());
    }

    public function test_user_edits_profile_and_password(): void
    {
        $user = User::factory()->create(['password' => 'secret123']);

        $this->postJson('/api/profile', ['name' => 'ใหม่'])->assertUnauthorized();
        $this->actingAs($user)->postJson('/api/profile', ['name' => 'ชื่อใหม่', 'phone' => '0812345678', 'avatar' => 'cute:3'])->assertOk();
        $this->getJson('/api/me')->assertJsonPath('user.name', 'ชื่อใหม่')->assertJsonPath('user.avatar', 'cute:3');
        $this->postJson('/api/profile', ['name' => 'x', 'avatar' => 'http://evil.test/a.png'])->assertStatus(422);

        $new = ['password' => 'newpass123', 'password_confirmation' => 'newpass123'];
        $this->postJson('/api/profile/password', ['current' => 'wrong', ...$new])->assertStatus(422);
        $this->postJson('/api/profile/password', ['current' => 'secret123', ...$new])->assertOk();
    }
}
