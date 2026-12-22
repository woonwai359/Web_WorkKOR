<?php

namespace Tests\Feature;

use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    use RefreshDatabase;

    public function test_locations_list_their_lockers(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->seed(DatabaseSeeder::class);

        $this->getJson('/api/locations')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonCount(8, 'data.0.lockers');
    }

    public function test_guest_has_no_user_and_cannot_log_out(): void
    {
        $this->getJson('/api/me')->assertExactJson(['user' => null]);
        $this->postJson('/api/logout')->assertUnauthorized();
    }

    public function test_google_login_without_keys_returns_to_the_site(): void
    {
        config(['services.google.client_id' => null]);

        $this->get('/api/auth/google/redirect')
            ->assertRedirect(config('app.url').'/?login_error=not_configured');
    }
}
