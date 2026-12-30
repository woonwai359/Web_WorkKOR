<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Approval extends Model
{
    public const MINUTES = 5;

    protected $guarded = [];

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function isWaiting(): bool
    {
        return $this->status === 'pending' && $this->created_at->gt(now()->subMinutes(self::MINUTES));
    }
}
