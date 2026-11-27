# Publicar esta carpeta en GitHub Pages

Esta carpeta (`web/`) es el sitio completo. Para publicarlo:

1. Crea un repositorio en GitHub (puede ser privado; si es público, revisa antes títulos, pies y transcripciones).
2. Sube **el contenido de esta carpeta** a la raíz del repositorio (o a la carpeta `docs/`).
3. En el repositorio: Settings → Pages → Source: Deploy from a branch, rama `main`, carpeta `/` (o `/docs` si la usaste).
4. Al cabo de un minuto, GitHub te dará la URL.

Los enlaces de Telegram (`t.me/c/…`) solo se abren si la persona es miembro del grupo Archivo Llinares.

## GoatCounter (visitas)

En `index.html` hay un hueco comentado al final. Cuando tengas cuenta en [GoatCounter](https://www.goatcounter.com/) (es gratuito), descomenta el `<script>` y sustituye `XXXXX` por el código de tu sitio. No hace falta servidor propio.

## Actualizar la web

La actualización no se hace aquí dentro. En la carpeta padre (`indice_web/`) está el script:

```bash
.venv/bin/python actualizar.py
```

Luego vuelve a subir los archivos nuevos de `datos/` (y, si han cambiado, el HTML/JS/CSS).

## Instalar

En la cabecera hay un botón **Instalar**. En Chrome, Edge o Android instala la web como aplicación; en iPhone o iPad: Compartir → Añadir a pantalla de inicio.
