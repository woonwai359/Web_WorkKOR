<?php

namespace Database\Seeders;

use App\Models\Location;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /** ข้อมูลตัวอย่างสำหรับสาธิต รันซ้ำได้โดยไม่ซ้ำแถว */
    public function run(): void
    {
        if (Location::exists()) {
            return;
        }

        $samples = [
            'จุดตั้งตู้ตัวอย่าง A' => ['อาคารตัวอย่าง ชั้น 1', 'A', 8],
            'จุดตั้งตู้ตัวอย่าง B' => ['โรงอาหารตัวอย่าง', 'B', 4],
        ];
        $demo = [2 => 'occupied', 3 => 'reserved', 7 => 'out_of_service'];

        foreach ($samples as $name => [$address, $prefix, $count]) {
            $location = Location::firstOrCreate(['name' => $name], ['address' => $address]);

            foreach (range(1, $count) as $i) {
                $location->lockers()->firstOrCreate(
                    ['number' => $prefix.$i],
                    ['status' => $demo[$i] ?? 'available'],
                );
            }
        }
    }
}
