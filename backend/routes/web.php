<?php

use App\Http\Controllers\GoogleAuthController;
use App\Models\Location;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::redirect('/', config('app.url'));

// อยู่ใน web group เพื่อใช้ session cookie และ CSRF
Route::prefix('api')->group(function () {
    Route::get('/locations', fn () => [
        'data' => Location::with(['lockers' => fn ($q) => $q->orderBy('id')->select('id', 'location_id', 'number', 'status')])
            ->orderBy('id')
            ->get(),
    ]);

    Route::get('/me', fn (Request $request) => ['user' => $request->user()?->only('name', 'email', 'role')]);

    Route::get('/auth/google/redirect', [GoogleAuthController::class, 'redirect']);
    Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback']);
    Route::post('/logout', [GoogleAuthController::class, 'logout'])->middleware('auth');
});
