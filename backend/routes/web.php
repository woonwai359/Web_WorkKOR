<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\AdminController;
use App\Http\Controllers\BookingController;
use App\Http\Controllers\DeviceController;
use App\Http\Controllers\FaceController;
use App\Http\Controllers\GoogleAuthController;
use App\Http\Controllers\ProfileController;
use App\Models\Location;
use App\Models\Locker;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::redirect('/', config('app.url'));

// อยู่ใน web group เพื่อใช้ session cookie และ CSRF
Route::prefix('api')->group(function () {
    Route::get('/locations', function () {
        $lights = Locker::lights();
        $locations = Location::with(['lockers' => fn ($q) => $q->orderBy('id')->select('id', 'location_id', 'number', 'status')])->orderBy('id')->get();
        $locations->each(fn (Location $l) => $l->lockers->each(fn (Locker $k) => $k->setAttribute('light', $lights[$k->id])));

        return ['data' => $locations];
    });

    Route::get('/me', fn (Request $request) => ['user' => ($user = $request->user()) ? [
        'name' => $user->name,
        'email' => $user->email,
        'role' => $user->role,
        'phone' => $user->phone,
        'avatar' => $user->avatar,
        'verified' => $user->hasVerifiedEmail(),
        'has_face' => $user->face_descriptor !== null,
        'has_password' => $user->password !== null,
    ] : null]);

    Route::get('/auth/google/redirect', [GoogleAuthController::class, 'redirect']);
    Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback']);
    Route::post('/logout', [GoogleAuthController::class, 'logout'])->middleware('auth');

    Route::middleware(['auth', 'throttle:10,1'])->group(function () {
        Route::post('/profile', [ProfileController::class, 'update']);
        Route::post('/profile/password', [ProfileController::class, 'password']);
    });

    Route::middleware('throttle:6,1')->group(function () {
        Route::post('/register', [AccountController::class, 'register']);
        Route::post('/login', [AccountController::class, 'login']);
        Route::post('/password/forgot', [AccountController::class, 'forgot']);
        Route::post('/password/reset', [AccountController::class, 'reset']);
        Route::post('/email/resend', [AccountController::class, 'resendVerification'])->middleware('auth');
    });
    Route::get('/email/verify/{id}/{hash}', [AccountController::class, 'verify'])->middleware('signed:relative')->name('verification.verify');

    // ใช้ตู้ได้เมื่อยืนยันอีเมลแล้วเท่านั้น
    Route::middleware(['auth', 'verified', 'throttle:30,1'])->group(function () {
        Route::post('/face', [FaceController::class, 'store']);
        Route::delete('/face', [FaceController::class, 'destroy']);
        Route::post('/bookings', [BookingController::class, 'store']);
        Route::post('/booking/retrieve', [BookingController::class, 'retrieve']);
        Route::post('/booking/pin', [BookingController::class, 'resetPin']);
        Route::post('/booking/verifying', [BookingController::class, 'verifying']);
        Route::post('/booking/pin/check', [BookingController::class, 'checkPin']);
        Route::post('/approvals/check', [BookingController::class, 'checkOtherPin']);
        Route::post('/approvals', [BookingController::class, 'requestApproval']);
        Route::post('/booking/approvals/{approval}', [BookingController::class, 'decide']);
    });
    // หน้าจอถามสถานะซ้ำๆ จึงไม่จำกัดความถี่แบบเดียวกับการกรอก PIN
    Route::middleware(['auth', 'verified'])->group(function () {
        Route::get('/booking', [BookingController::class, 'show']);
        Route::get('/approvals/{approval}', [BookingController::class, 'approvalStatus']);
    });

    Route::middleware(['auth', 'can:admin'])->prefix('admin')->group(function () {
        Route::get('/overview', [AdminController::class, 'overview']);
        Route::post('/alerts/{alert}', [AdminController::class, 'alert']);
        Route::post('/locations/{location}/price', [AdminController::class, 'price']);
        Route::post('/locations', [AdminController::class, 'createLocation']);
        Route::post('/locations/{location}', [AdminController::class, 'updateLocation']);
        Route::post('/locations/{location}/lockers', [AdminController::class, 'addLocker']);
        Route::delete('/lockers/{locker}', [AdminController::class, 'deleteLocker']);
        Route::delete('/locations/{location}', [AdminController::class, 'deleteLocation']);
        Route::get('/users', [AdminController::class, 'users']);
        Route::post('/users/{user}/role', [AdminController::class, 'role']);
        Route::post('/lockers/{locker}/open', [AdminController::class, 'open']);
        Route::post('/lockers/{locker}/maintenance', [AdminController::class, 'maintenance']);
    });

    Route::get('/device/commands', [DeviceController::class, 'commands']);
    Route::post('/device/status', [DeviceController::class, 'status']);
});
