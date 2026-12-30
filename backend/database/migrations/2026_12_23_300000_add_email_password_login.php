<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('google_id')->nullable()->change();
            $table->string('password')->nullable();
            $table->dateTime('email_verified_at')->nullable();
        });

        // บัญชีเดิมมาจาก Google ซึ่งยืนยันอีเมลแล้ว
        DB::table('users')->whereNotNull('google_id')->update(['email_verified_at' => now()]);

        Schema::create('password_reset_tokens', function (Blueprint $table) {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('password_reset_tokens');
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['password', 'email_verified_at']));
    }
};
