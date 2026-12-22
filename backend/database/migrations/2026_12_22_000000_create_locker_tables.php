<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('locations', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->string('address');
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->unsignedInteger('price_per_hour')->default(0);
            $table->timestamps();
        });

        Schema::create('lockers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('location_id')->constrained()->cascadeOnDelete();
            $table->string('number', 10);
            // available | reserved | occupied | out_of_service
            $table->string('status', 20)->default('available');
            $table->timestamps();
            $table->unique(['location_id', 'number']);
        });

        Schema::create('bookings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained();
            $table->foreignId('locker_id')->constrained();
            // ใส่ค่าเฉพาะตอนการจองยังใช้งานอยู่ unique จึงบังคับ "คนละ 1 ช่อง" และ "ช่องละ 1 คน"
            $table->unsignedBigInteger('active_user_id')->nullable()->unique();
            $table->unsignedBigInteger('active_locker_id')->nullable()->unique();
            $table->string('pin_hash');
            $table->unsignedInteger('amount')->default(0);
            $table->unsignedInteger('weight_in_grams')->nullable();
            $table->unsignedInteger('weight_out_grams')->nullable();
            $table->dateTime('started_at');
            $table->dateTime('expires_at');
            $table->dateTime('ended_at')->nullable();
            $table->timestamps();
        });

        Schema::create('events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('locker_id')->constrained();
            $table->foreignId('user_id')->nullable()->constrained();
            $table->string('type', 50)->index();
            $table->json('data')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('alerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('locker_id')->constrained();
            $table->foreignId('user_id')->nullable()->constrained();
            $table->string('level', 10); // urgent | warning
            $table->string('message');
            $table->dateTime('acknowledged_at')->nullable();
            $table->dateTime('resolved_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['alerts', 'events', 'bookings', 'lockers', 'locations'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
