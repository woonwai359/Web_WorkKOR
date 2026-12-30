<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lockers', fn (Blueprint $t) => $t->dateTime('verifying_until')->nullable());
    }

    public function down(): void
    {
        Schema::table('lockers', fn (Blueprint $t) => $t->dropColumn('verifying_until'));
    }
};
