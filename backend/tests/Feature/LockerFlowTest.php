<?php

namespace Tests\Feature;

use App\Models\Locker;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LockerFlowTest extends TestCase
{
    use RefreshDatabase;

    private array $face;

    private array $stranger;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->face = array_fill(0, 128, 0.1);
        $this->stranger = array_fill(0, 128, -0.1);
    }

    private function member(): User
    {
        $user = User::factory()->create();
        $this->actingAs($user)->postJson('/api/face', ['consent' => true, 'descriptor' => $this->face])->assertOk();

        return $user->refresh();
    }

    private function freeLocker(): Locker
    {
        return Locker::where('status', 'available')->firstOrFail();
    }

    public function test_deposit_then_retrieve_with_pin_and_face(): void
    {
        $this->member();
        $locker = $this->freeLocker();

        $this->postJson('/api/bookings', ['locker_id' => $locker->id, 'pin' => '1234', 'hours' => 2])->assertCreated();
        $this->assertSame('occupied', $locker->refresh()->status);
        $this->postJson('/api/bookings', ['locker_id' => $this->freeLocker()->id, 'pin' => '1234', 'hours' => 2])->assertConflict();
        $this->deleteJson('/api/face')->assertConflict();

        $this->postJson('/api/booking/retrieve', ['pin' => '1234', 'descriptor' => $this->face])->assertOk();
        $this->assertSame('available', $locker->refresh()->status);
    }

    public function test_three_wrong_attempts_lock_the_booking(): void
    {
        $this->member();
        $this->postJson('/api/bookings', ['locker_id' => $this->freeLocker()->id, 'pin' => '1234', 'hours' => 2])->assertCreated();

        $this->postJson('/api/booking/retrieve', ['pin' => '0000', 'descriptor' => $this->face])->assertStatus(422);
        $this->postJson('/api/booking/retrieve', ['pin' => '1234', 'descriptor' => $this->stranger])->assertStatus(422);
        $this->postJson('/api/booking/retrieve', ['pin' => '0000', 'descriptor' => $this->face])->assertStatus(423);
        $this->postJson('/api/booking/retrieve', ['pin' => '1234', 'descriptor' => $this->face])->assertStatus(423);
        $this->assertDatabaseHas('alerts', ['level' => 'urgent']);
    }

    public function test_pin_can_be_reset_only_with_the_owner_face(): void
    {
        $this->member();
        $this->postJson('/api/bookings', ['locker_id' => $this->freeLocker()->id, 'pin' => '1234', 'hours' => 2])->assertCreated();

        $this->postJson('/api/booking/pin', ['pin' => '9999', 'descriptor' => $this->stranger])->assertStatus(422);
        $this->postJson('/api/booking/pin', ['pin' => '5678', 'descriptor' => $this->face])->assertOk();
        $this->postJson('/api/booking/retrieve', ['pin' => '5678', 'descriptor' => $this->face])->assertOk();
    }

    public function test_deposit_needs_login_and_a_registered_face(): void
    {
        $id = $this->freeLocker()->id;
        $this->postJson('/api/bookings', ['locker_id' => $id, 'pin' => '1234', 'hours' => 2])->assertUnauthorized();
        $this->actingAs(User::factory()->create())->postJson('/api/bookings', ['locker_id' => $id, 'pin' => '1234', 'hours' => 2])->assertConflict();
    }

    public function test_only_admin_can_open_a_locker_and_device_gets_the_command_once(): void
    {
        $this->member();
        $locker = $this->freeLocker();
        $this->getJson('/api/admin/overview')->assertForbidden();

        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin', 'face_descriptor' => $this->face])->save();
        $url = "/api/admin/lockers/{$locker->id}/open";
        $this->actingAs($admin)->postJson($url, ['reason' => 'ทดสอบ', 'descriptor' => $this->stranger])->assertStatus(422);
        $this->postJson($url, ['reason' => 'ทดสอบ', 'descriptor' => $this->face])->assertOk();
        $this->getJson('/api/admin/overview')->assertOk();

        config(['services.device.key' => 'test-device-key']);
        $this->getJson('/api/device/commands')->assertUnauthorized();
        $header = ['X-Device-Key' => 'test-device-key'];
        $this->getJson('/api/device/commands', $header)->assertJsonPath('open', [$locker->number]);
        $this->getJson('/api/device/commands', $header)->assertJsonPath('open', []);
    }

    public function test_friend_can_collect_only_after_the_owner_allows(): void
    {
        $owner = $this->member();
        $locker = $this->freeLocker();
        $this->postJson('/api/bookings', ['locker_id' => $locker->id, 'pin' => '1234', 'hours' => 2])->assertCreated();

        $friend = User::factory()->create();
        $id = $this->actingAs($friend)->postJson('/api/approvals', [
            'locker_id' => $locker->id, 'pin' => '1234', 'photo' => 'data:image/jpeg;base64,AAAA',
        ])->assertCreated()->json('id');
        $this->getJson("/api/approvals/{$id}")->assertJsonPath('status', 'pending');
        $this->postJson("/api/booking/approvals/{$id}", ['allow' => true])->assertNotFound();

        $this->actingAs($owner)->getJson('/api/booking')->assertJsonCount(1, 'approvals');
        $this->postJson("/api/booking/approvals/{$id}", ['allow' => true])->assertOk();
        $this->assertSame('available', $locker->refresh()->status);
        $this->assertDatabaseHas('approvals', ['status' => 'allowed', 'photo' => null]);
    }

    public function test_device_sensors_record_weight_and_raise_alerts(): void
    {
        $this->member();
        $locker = $this->freeLocker();
        $this->postJson('/api/bookings', ['locker_id' => $locker->id, 'pin' => '1234', 'hours' => 2])->assertCreated();

        config(['services.device.key' => 'test-device-key']);
        $header = ['X-Device-Key' => 'test-device-key'];
        $send = fn (bool $closed, int $grams) => $this->postJson('/api/device/status', ['locker' => $locker->number, 'door_closed' => $closed, 'weight_grams' => $grams], $header)->assertOk();

        $send(true, 1250);
        $this->getJson('/api/booking')->assertJsonPath('receipt.in', 1250);
        $this->travel(5)->minutes();
        $send(true, 100);
        $this->assertDatabaseHas('alerts', ['message' => 'น้ำหนักหายโดยไม่มีการเปิดตู้']);
        $send(false, 100);
        $this->getJson('/api/device/commands', $header)->assertJsonPath("lights.{$locker->number}", 'alarm');
    }

    public function test_admin_manages_locations_and_lockers_without_reseeding_samples(): void
    {
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();
        $location = $this->freeLocker()->location;

        $this->actingAs($admin)->postJson("/api/admin/locations/{$location->id}", ['name' => 'หอสมุด', 'address' => 'ชั้น 1'])->assertOk();
        $this->postJson("/api/admin/locations/{$location->id}/lockers", ['number' => 'Z1'])->assertCreated();
        $this->postJson("/api/admin/locations/{$location->id}/lockers", ['number' => 'Z1'])->assertStatus(422);
        $this->deleteJson('/api/admin/lockers/'.Locker::where('number', 'Z1')->value('id'))->assertOk();

        $this->seed(DatabaseSeeder::class);
        $this->getJson('/api/locations')->assertJsonCount(2, 'data')->assertJsonPath('data.0.name', 'หอสมุด');
    }

    public function test_web_and_locker_show_the_same_light(): void
    {
        $this->member();
        $locker = $this->freeLocker();
        $light = function () use ($locker) {
            $lockers = collect($this->getJson('/api/locations')->json('data'))->flatMap(fn ($l) => $l['lockers']);

            return $lockers->firstWhere('id', $locker->id)['light'];
        };

        $this->assertSame('green', $light());
        $this->postJson('/api/bookings', ['locker_id' => $locker->id, 'pin' => '1234', 'hours' => 2]);
        $this->assertSame('red', $light());
        $this->postJson('/api/booking/verifying')->assertOk();
        $this->assertSame('blue', $light());
        foreach (range(1, 3) as $i) {
            $this->postJson('/api/booking/retrieve', ['pin' => '0000', 'descriptor' => $this->face]);
        }
        $this->assertSame('alarm', $light());
    }

    public function test_admin_confirms_with_password_and_manages_users(): void
    {
        $admin = User::factory()->create(['password' => 'adminpass1']);
        $admin->forceFill(['role' => 'admin'])->save();
        $other = User::factory()->create();
        $locker = $this->freeLocker();
        $url = "/api/admin/lockers/{$locker->id}/open";

        $this->actingAs($admin)->postJson($url, ['reason' => 'ทดสอบ', 'password' => 'wrong'])->assertStatus(422);
        $this->postJson($url, ['reason' => 'ทดสอบ', 'password' => 'adminpass1'])->assertOk();
        $this->getJson('/api/admin/users')->assertOk()->assertJsonCount(2, 'users');
        $this->postJson("/api/admin/users/{$admin->id}/role", ['role' => 'user'])->assertConflict();
        $this->postJson("/api/admin/users/{$other->id}/role", ['role' => 'admin'])->assertOk();
        $this->assertSame('admin', $other->refresh()->role);
        $this->deleteJson("/api/admin/locations/{$locker->location_id}")->assertConflict();
    }

    public function test_wrong_pin_is_rejected_before_face_scan_and_counts_toward_lock(): void
    {
        $this->member();
        $this->postJson('/api/bookings', ['locker_id' => $this->freeLocker()->id, 'pin' => '1234', 'hours' => 2])->assertCreated();

        $this->postJson('/api/booking/pin/check', ['pin' => '1234'])->assertOk();
        $this->postJson('/api/booking/pin/check', ['pin' => '0000'])->assertStatus(422);
        $this->postJson('/api/booking/pin/check', ['pin' => '0000'])->assertStatus(422);
        $this->postJson('/api/booking/pin/check', ['pin' => '0000'])->assertStatus(423);
        $this->postJson('/api/booking/pin/check', ['pin' => '1234'])->assertStatus(423);
    }

    public function test_user_chooses_how_many_hours_up_to_24(): void
    {
        $this->member();
        $id = $this->freeLocker()->id;

        $this->postJson('/api/bookings', ['locker_id' => $id, 'pin' => '1234', 'hours' => 25])->assertStatus(422);
        $this->postJson('/api/bookings', ['locker_id' => $id, 'pin' => '1234', 'hours' => 0])->assertStatus(422);
        $this->freezeSecond();
        $this->postJson('/api/bookings', ['locker_id' => $id, 'pin' => '1234', 'hours' => 3])->assertCreated();
        $this->getJson('/api/booking')->assertJsonPath('booking.expires_at', now()->addHours(3)->toIso8601String());
    }

    public function test_alarm_stops_after_the_lock_ends_and_alert_closes_on_retrieve(): void
    {
        $this->member();
        $locker = $this->freeLocker();
        $this->postJson('/api/bookings', ['locker_id' => $locker->id, 'pin' => '1234', 'hours' => 2])->assertCreated();
        foreach (range(1, 3) as $i) {
            $this->postJson('/api/booking/pin/check', ['pin' => '0000']);
        }
        $this->assertSame('alarm', Locker::lights()[$locker->id]);

        $this->travel(6)->minutes();
        $this->assertSame('red', Locker::lights()[$locker->id]);

        $this->postJson('/api/booking/retrieve', ['pin' => '1234', 'descriptor' => $this->face])->assertOk();
        $this->assertSame('green', Locker::lights()[$locker->id]);
        $this->assertDatabaseMissing('alerts', ['locker_id' => $locker->id, 'resolved_at' => null]);
    }
}
