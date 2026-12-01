# Speaking testleri için kısa İngilizce konuşma kayıtları (SPEC 9.2). Yalnızca fixture değişince çalıştırılır.
#   powershell -ExecutionPolicy Bypass -File scripts/make-speech-fixtures.ps1
# Windows'un konuşma sentezi (System.Speech) → e2e/fixtures/speech.wav (16 kHz, mono)
# ffmpeg → speech.webm (Opus; Chrome'un MediaRecorder biçimi) ve speech.m4a (AAC; iPhone Safari'nin biçimi).
# speech.wav Chromium'un sahte mikrofonuna verilir (--use-file-for-fake-audio-capture); webm ve m4a
# `npm run ai:smoke -- speaking` ile iki biçimin Gemini'de çalıştığını doğrulamak için kullanılır.
$ErrorActionPreference = "Stop"
$dir = Join-Path $PSScriptRoot "..\e2e\fixtures"
$tmp = Join-Path $dir "speech-raw.wav"
$wav = Join-Path $dir "speech.wav"
$text = "I usually spend my weekends with my friends. We play basketball in the park near my house, and sometimes we build small robots together. I think it is a great way to relax after a busy week at school."

Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice = $synth.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like "en-*" } | Select-Object -First 1
if ($voice) { $synth.SelectVoice($voice.VoiceInfo.Name) }
$synth.Rate = 0
$synth.SetOutputToWaveFile($tmp)
$synth.Speak($text)
$synth.Dispose()

ffmpeg -hide_banner -loglevel error -y -i $tmp -ar 16000 -ac 1 -c:a pcm_s16le $wav
ffmpeg -hide_banner -loglevel error -y -i $wav -c:a libopus -b:a 32k (Join-Path $dir "speech.webm")
ffmpeg -hide_banner -loglevel error -y -i $wav -c:a aac -b:a 48k -movflags +faststart (Join-Path $dir "speech.m4a")
Remove-Item $tmp
Get-ChildItem $dir -Filter "speech.*" | Format-Table Name, Length
