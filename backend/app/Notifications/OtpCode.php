<?php

namespace App\Notifications;

use App\Support\Otp;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class OtpCode extends Notification
{
    public function __construct(public string $code, public string $purpose) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('รหัส OTP สำหรับ'.$this->purpose)
            ->line('รหัส OTP ของคุณสำหรับ'.$this->purpose)
            ->line('**'.$this->code.'**')
            ->line('ใช้ได้ '.Otp::MINUTES.' นาที และใช้ได้ครั้งเดียว ห้ามบอกใคร')
            ->line('ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร');
    }
}
