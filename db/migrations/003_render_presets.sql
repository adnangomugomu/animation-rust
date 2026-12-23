ALTER TABLE animations ADD COLUMN render_preset TEXT NOT NULL DEFAULT 'landscape-1080p';
ALTER TABLE animations ADD COLUMN render_width INTEGER NOT NULL DEFAULT 1920;
ALTER TABLE animations ADD COLUMN render_height INTEGER NOT NULL DEFAULT 1080;

UPDATE animations
SET render_preset = 'portrait-1080p', render_width = 1080, render_height = 1920
WHERE EXISTS (
  SELECT 1 FROM artifacts a
  WHERE a.animation_id = animations.id
    AND a.stage = 'render'
    AND a.meta LIKE '%"res":[1080,1920]%'
);

UPDATE animations
SET render_preset = 'portrait-720p', render_width = 720, render_height = 1280
WHERE EXISTS (
  SELECT 1 FROM artifacts a
  WHERE a.animation_id = animations.id
    AND a.stage = 'render'
    AND a.meta LIKE '%"res":[720,1280]%'
);

UPDATE animations
SET render_preset = 'portrait-480p', render_width = 480, render_height = 854
WHERE EXISTS (
  SELECT 1 FROM artifacts a
  WHERE a.animation_id = animations.id
    AND a.stage = 'render'
    AND a.meta LIKE '%"res":[480,854]%'
);

UPDATE animations
SET render_preset = 'portrait-360p', render_width = 360, render_height = 640
WHERE EXISTS (
  SELECT 1 FROM artifacts a
  WHERE a.animation_id = animations.id
    AND a.stage = 'render'
    AND a.meta LIKE '%"res":[360,640]%'
);

UPDATE animations
SET render_preset = 'landscape-720p', render_width = 1280, render_height = 720
WHERE EXISTS (
  SELECT 1 FROM artifacts a
  WHERE a.animation_id = animations.id
    AND a.stage = 'render'
    AND a.meta LIKE '%"res":[1280,720]%'
);

UPDATE animations
SET render_preset = 'landscape-480p', render_width = 854, render_height = 480
WHERE EXISTS (
  SELECT 1 FROM artifacts a
  WHERE a.animation_id = animations.id
    AND a.stage = 'render'
    AND a.meta LIKE '%"res":[854,480]%'
);

UPDATE animations
SET render_preset = 'landscape-360p', render_width = 640, render_height = 360
WHERE EXISTS (
  SELECT 1 FROM artifacts a
  WHERE a.animation_id = animations.id
    AND a.stage = 'render'
    AND a.meta LIKE '%"res":[640,360]%'
);
