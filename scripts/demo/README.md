# Datos de demo

Genera `supabase/seed/demo.sql`: 100 usuarios con música real (Deezer), likes, matches,
partidas y denuncias. Los perfiles quedan con `is_demo = true` y **solo los ven los administradores**.

```bash
cd scripts/demo
python3 fetch_deezer.py   # opcional: refresca canciones (deezer.json)
python3 gen_seed.py       # genera demo.sql (cópialo a supabase/seed/)
```

Cargar: ejecutar `supabase/seed/demo.sql` en el SQL Editor (necesita las migraciones 001–005).
Borrar: botón "Borrar demo" en el panel de moderación, o `select admin_purge_demo();`.
