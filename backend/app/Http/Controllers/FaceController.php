<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use Illuminate\Http\Request;

class FaceController extends Controller
{
    public function store(Request $request)
    {
        $data = $request->validate([
            'consent' => ['accepted'],
            'descriptor' => ['required', 'array', 'size:128'],
            'descriptor.*' => ['numeric', 'between:-2,2'],
        ]);

        // ห้ามเปลี่ยนใบหน้าระหว่างมีของฝาก ไม่งั้นคนที่ได้บัญชีไปจะเปิดตู้ได้
        if ($this->hasBooking($request)) {
            return response()->json(['message' => 'เปลี่ยนใบหน้าไม่ได้ระหว่างที่มีของฝากอยู่'], 409);
        }

        $request->user()->forceFill([
            'face_descriptor' => array_map('floatval', $data['descriptor']),
            'face_consented_at' => now(),
        ])->save();

        return ['ok' => true];
    }

    public function destroy(Request $request)
    {
        if ($this->hasBooking($request)) {
            return response()->json(['message' => 'ลบข้อมูลใบหน้าได้หลังรับของแล้ว'], 409);
        }

        $request->user()->forceFill(['face_descriptor' => null, 'face_consented_at' => null])->save();

        return response()->noContent();
    }

    private function hasBooking(Request $request): bool
    {
        return Booking::where('active_user_id', $request->user()->id)->exists();
    }
}
