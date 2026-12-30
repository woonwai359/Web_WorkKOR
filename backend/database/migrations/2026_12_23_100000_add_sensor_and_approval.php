<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lockers', function (Blueprint $table) {
            $table->dateTime('commanded_at')->nullable(); // สั่งเปิดครั้งล่าสุด ใช้แยกการเปิดปกติกับการงัด
            $table->boolean('door_closed')->nullable();
            $table->integer('weight_grams')->nullable();
        });

        Schema::create('approvals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained()->cascadeOnDelete();
            $table->foreignId('requester_id')->constrained('users');
            $table->longText('photo')->nullable(); // ลบทิ้งทันทีที่เจ้าของตัดสินใจ
            $table->string('status', 10)->default('pending'); // pending | allowed | denied
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('approvals');
        Schema::table('lockers', fn (Blueprint $t) => $t->dropColumn(['commanded_at', 'door_closed', 'weight_grams']));
    }
};
