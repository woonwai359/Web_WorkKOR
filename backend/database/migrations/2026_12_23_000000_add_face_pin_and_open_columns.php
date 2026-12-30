<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->text('face_descriptor')->nullable(); // เข้ารหัสด้วย APP_KEY
            $table->dateTime('face_consented_at')->nullable();
            $table->dateTime('terms_accepted_at')->nullable();
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->unsignedTinyInteger('failed_attempts')->default(0);
            $table->dateTime('locked_until')->nullable();
        });

        Schema::table('lockers', function (Blueprint $table) {
            $table->dateTime('open_requested_at')->nullable(); // คำสั่งเปิดที่ตู้ยังไม่ได้รับ
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['face_descriptor', 'face_consented_at', 'terms_accepted_at']));
        Schema::table('bookings', fn (Blueprint $t) => $t->dropColumn(['failed_attempts', 'locked_until']));
        Schema::table('lockers', fn (Blueprint $t) => $t->dropColumn('open_requested_at'));
    }
};
