<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;

class ProfileController extends Controller
{
    public function update(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'phone' => ['nullable', 'regex:/^0\d{8,9}$/'],
            // cute:1..6 คือรูปน้องน่ารักในเว็บ รูปจาก Google เก็บตามเดิมถ้าไม่ส่งมา
            'avatar' => ['nullable', 'regex:/^cute:[1-6]$/'],
        ], [
            'name.required' => 'กรุณากรอกชื่อ',
            'phone.regex' => 'เบอร์โทรต้องขึ้นต้นด้วย 0 และมี 9–10 หลัก',
        ]);

        $request->user()->forceFill([
            'name' => $data['name'],
            'phone' => $data['phone'] ?? null,
            ...(empty($data['avatar']) ? [] : ['avatar' => $data['avatar']]),
        ])->save();

        return ['ok' => true];
    }

    /** เปลี่ยนรหัสผ่าน บัญชีที่มีรหัสอยู่แล้วต้องกรอกรหัสเดิม */
    public function password(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'current' => [$user->password ? 'required' : 'nullable', 'string'],
            'password' => ['required', 'confirmed', Password::min(8)->letters()->numbers()],
        ], [
            'current.required' => 'กรุณากรอกรหัสผ่านเดิม',
            'password.confirmed' => 'รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน',
            'password.min' => 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัว',
            'password.letters' => 'รหัสผ่านต้องมีตัวอักษร',
            'password.numbers' => 'รหัสผ่านต้องมีตัวเลข',
        ]);

        if ($user->password && ! Hash::check($data['current'], $user->password)) {
            return response()->json(['message' => 'รหัสผ่านเดิมไม่ถูกต้อง'], 422);
        }

        $user->forceFill(['password' => $data['password'], 'remember_token' => null])->save();
        // ออกจากระบบในเครื่องอื่น
        DB::table('sessions')->where('user_id', $user->id)->where('id', '!=', $request->session()->getId())->delete();

        return ['ok' => true];
    }
}
