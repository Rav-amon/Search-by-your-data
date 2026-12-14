# -*- coding: utf-8 -*-
"""Сборка демо-видео Team Knowledge из скриншотов UI (2–4 минуты)."""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
import imageio.v2 as imageio
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent
FRAMES_DIR = ROOT / 'frames'
OUT_PATH = ROOT / 'team-knowledge-demo.mp4'
WIDTH = 1280
HEIGHT = 720
FPS = 2
BG = (243, 239, 230)

# filename | duration | title | body | fill_card (крупный кадр карточки)
SCENES: list[tuple[str | None, float, str, str, bool]] = [
  (
    None,
    8,
    'Team Knowledge',
    'Демо: база знаний команды — вопрос, источники, аудит и ручная проверка',
    False
  ),
  (
    'demo-01b-documents-list.png',
    18,
    '1. Документы',
    'Материалы команды загружены в базу знаний и видны в витрине',
    False
  ),
  (
    'demo-02-ask-sources.png',
    16,
    '2. Ключевой сценарий',
    'Пользователь задаёт вопрос: «Во сколько начинается стендап?»',
    False
  ),
  (
    'demo-03-answer-sources.png',
    28,
    '3. Ответ с источниками',
    'Система отвечает только по найденным фрагментам и показывает цитату + document_id',
    False
  ),
  (
    'demo-04-needs-review.png',
    28,
    '4. Ручная проверка',
    'Вопрос вне базы → «данных недостаточно», метка «требует проверки», sources пустые',
    False
  ),
  (
    'demo-05-history.png',
    18,
    '5. История',
    'Все вопросы сохраняются; фильтр «требует проверки» для очереди ревью',
    False
  ),
  (
    'demo-06-qa-card.png',
    26,
    '6. Карточка вопроса',
    'Ответ, пустые источники и причина: «Подходящие фрагменты не найдены»',
    True
  ),
  (
    'demo-07-audit-card.png',
    26,
    '7. Карточка аудита',
    'POST /kb/ask, status=error, причина ручной проверки в error + input/output',
    True
  ),
  (
    None,
    10,
    'Итог',
    'Доказуемые ответы с цитатами. Если данных нет — честная ручная проверка и аудит.',
    False
  ),
]


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
  candidates = [
    r'C:\Windows\Fonts\segoeui.ttf',
    r'C:\Windows\Fonts\arial.ttf',
    r'C:\Windows\Fonts\calibri.ttf',
  ]
  for path in candidates:
    try:
      return ImageFont.truetype(path, size=size)
    except OSError:
      continue
  return ImageFont.load_default()


def make_title_slide(title: str, subtitle: str) -> Image.Image:
  img = Image.new('RGB', (WIDTH, HEIGHT), BG)
  draw = ImageDraw.Draw(img)
  draw.rectangle((0, 0, WIDTH, 12), fill=(47, 110, 92))
  draw.rectangle((0, HEIGHT - 12, WIDTH, HEIGHT), fill=(47, 110, 92))

  title_font = load_font(54)
  sub_font = load_font(28)
  brand_font = load_font(22)

  draw.text((64, 80), 'Team Knowledge', font=brand_font, fill=(47, 110, 92))
  draw.text((64, 260), title, font=title_font, fill=(31, 42, 36))

  words = subtitle.split()
  lines: list[str] = []
  current = ''
  for word in words:
    trial = f'{current} {word}'.strip()
    if draw.textlength(trial, font=sub_font) < WIDTH - 128:
      current = trial
    else:
      lines.append(current)
      current = word
  if current:
    lines.append(current)

  y = 360
  for line in lines:
    draw.text((64, y), line, font=sub_font, fill=(95, 107, 99))
    y += 40

  return img


def trim_whitespace(shot: Image.Image, pad: int = 8) -> Image.Image:
  """Обрезает пустой фон и полосу скроллбара вокруг карточки."""
  # убираем правый скроллбар браузера, если есть
  if shot.width > 40:
    shot = shot.crop((0, 0, shot.width - 18, shot.height))

  arr = np.asarray(shot).astype(np.int16)
  bg = np.array(BG, dtype=np.int16)
  diff = np.abs(arr - bg).sum(axis=2)
  mask = diff > 25
  rows = np.where(mask.any(axis=1))[0]
  cols = np.where(mask.any(axis=0))[0]
  if len(rows) == 0 or len(cols) == 0:
    return shot

  top, bottom = int(rows[0]), int(rows[-1])
  left, right = int(cols[0]), int(cols[-1])
  left = max(0, left - pad)
  top = max(0, top - pad)
  right = min(shot.width - 1, right + pad)
  bottom = min(shot.height - 1, bottom + pad)
  return shot.crop((left, top, right + 1, bottom + 1))


def fit_screenshot(
  path: Path,
  caption_title: str,
  caption_body: str,
  fill_card: bool = False
) -> Image.Image:
  canvas = Image.new('RGB', (WIDTH, HEIGHT), BG)
  shot = Image.open(path).convert('RGB')

  if fill_card:
    shot = trim_whitespace(shot, pad=10)
    top_bar = 40
    bottom_bar = 48
    side_pad = 16
  else:
    top_bar = 56
    bottom_bar = 70
    side_pad = 40

  max_w = WIDTH - side_pad * 2
  max_h = HEIGHT - top_bar - bottom_bar
  ratio = min(max_w / shot.width, max_h / shot.height)
  new_size = (max(1, int(shot.width * ratio)), max(1, int(shot.height * ratio)))
  shot = shot.resize(new_size, Image.Resampling.LANCZOS)

  x = (WIDTH - new_size[0]) // 2
  y = top_bar + (max_h - new_size[1]) // 2
  canvas.paste(shot, (x, y))

  draw = ImageDraw.Draw(canvas)
  title_font = load_font(24 if fill_card else 26)
  body_font = load_font(18 if fill_card else 20)
  draw.rectangle((0, 0, WIDTH, top_bar), fill=(31, 42, 36))
  draw.text((20, 8 if fill_card else 14), caption_title, font=title_font, fill=(255, 255, 255))
  draw.rectangle((0, HEIGHT - bottom_bar, WIDTH, HEIGHT), fill=(47, 110, 92))
  draw.text(
    (20, HEIGHT - bottom_bar + (12 if fill_card else 18)),
    caption_body,
    font=body_font,
    fill=(255, 255, 255)
  )
  return canvas


def main() -> None:
  slides: list[tuple[Image.Image, float]] = []
  total = 0.0

  for filename, duration, title, body, fill_card in SCENES:
    if filename is None:
      frame = make_title_slide(title, body)
    else:
      path = FRAMES_DIR / filename
      if not path.exists():
        raise FileNotFoundError(f'Нет кадра: {path}')
      frame = fit_screenshot(path, title, body, fill_card=fill_card)
    slides.append((frame, duration))
    total += duration

  print(f'Длительность демо: {total:.0f} сек (~{total / 60:.1f} мин)')

  writer = imageio.get_writer(
    OUT_PATH,
    fps=FPS,
    codec='libx264',
    quality=8,
    ffmpeg_log_level='error',
    macro_block_size=1,
    ffmpeg_params=['-pix_fmt', 'yuv420p'],
  )

  try:
    for frame, duration in slides:
      n_frames = max(1, int(duration * FPS))
      arr = np.asarray(frame)
      for _ in range(n_frames):
        writer.append_data(arr)
  finally:
    writer.close()

  print(f'ffmpeg: {imageio_ffmpeg.get_ffmpeg_exe()}')
  print(f'Готово: {OUT_PATH}')


if __name__ == '__main__':
  main()
