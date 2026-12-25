# Higo Driver

Sitio público de información, pre-registro y seguimiento para aspirantes a conductores Higo.

## Flujo implementado

1. El aspirante completa dos pasos de pre-registro sin adjuntar documentos. El código y los datos se registran en Higo App antes de intentar enviar correo.
2. El servidor genera un código `HD-YYYYMMDD-XXXXXXXX`.
3. La solicitud aparece directamente en el panel protegido. El correo al aspirante es una notificación, no una condición de registro.
4. El código y el correo permiten consultar el estado en `/status/`.
5. Para solicitudes válidas de Higuerote/Brión sin duplicados, Higo App intenta enviar automáticamente un enlace seguro por email. Otras solicitudes mantienen la revisión manual. Cada documento se guarda por separado; completar seis no equivale a aprobación.
6. Los precios y períodos no están fijados en el HTML: `/api/public-config.php` publica el catálogo vigente.

## Archivos privados en Hostinger

La carpeta privada debe vivir fuera de `public_html`:

```text
/Private/smtp-config.php
/Private/driver-applications.json        # creado automáticamente
/Private/higodriver-funnel.json          # creado automáticamente
/Private/higodriver-public-config.php    # opcional
```

`/Private/smtp-config.php` parte de `api/_smtp_config.example.php` y nunca debe versionarse.

### Catálogo público opcional

`/Private/higodriver-public-config.php` puede devolver:

```php
<?php
return [
    'membership_note' => 'Consulta la oferta vigente en Higo Pay.',
    'plans' => [
        [
            'id' => 'moto',
            'name' => 'Higo Moto',
            'tag' => 'Movilidad ágil',
            'description' => 'Descripción pública.',
            'price_label' => 'Ver oferta vigente en Higo Pay',
            'features' => ['Viajes', 'Envíos'],
            'featured' => false,
        ],
    ],
];
```

Solo los campos permitidos por `public-config.php` llegan al navegador.

## Estado de solicitudes

Los estados públicos soportados son:

- `received`
- `under_review`
- `documents_requested`
- `approved`
- `waitlist`
- `rejected`

El endpoint privado `POST /api/admin-update-status.php` requiere el encabezado `X-Higo-Admin-Secret`. Para habilitarlo agrega `status_update_secret` en `smtp-config.php`.

Ejemplo:

```bash
curl -X POST https://higodriver.com/api/admin-update-status.php \
  -H 'Content-Type: application/json' \
  -H 'X-Higo-Admin-Secret: TU_SECRETO' \
  -d '{"application_id":"HD-20260724-ABCDEF12","status":"under_review"}'
```

## Analítica del embudo

`/api/track.php` registra únicamente conteos agregados por día y evento. No usa cookies, identificadores publicitarios ni almacena correo, cédula o teléfono.

Eventos:

- `page_view`
- `cta_click`
- `form_start`
- `form_step`
- `form_error`
- `application_submitted`
- `status_lookup`

## Seguridad

- CORS restringido a orígenes autorizados.
- Rate limiting por IP.
- Honeypot anti-bot.
- Idempotencia para evitar solicitudes duplicadas.
- No se aceptan archivos en el endpoint público.
- Datos de seguimiento almacenados fuera de `public_html`.
- Correo y placa guardados solo como hash en el archivo de seguimiento.
- Cabeceras de seguridad y CSP mediante `.htaccess`.
- Configuración SMTP fuera de GitHub y fuera de la raíz pública.

## Despliegue

Hostinger está conectado al repositorio privado mediante deploy key y webhook. La rama de producción es `main` y la ruta de instalación es `/` (`public_html`).

Proceso recomendado:

1. Crear rama `agent/...`.
2. Validar PHP y JavaScript.
3. Abrir Pull Request.
4. Fusionar a `main`.
5. Verificar el webhook y hacer prueba de humo en producción.

### Prueba de humo del backend moderno

Después de desplegar, una solicitud vacía debe fallar por validación de campos antes de intentar usar SMTP:

```bash
curl -sS -X POST https://higodriver.com/api/register-driver.php
```

La respuesta esperada empieza con:

```json
{"ok":false,"error":"missing_field"}
```

Si responde `mail_config_missing`, revisa que `/Private/smtp-config.php` sea legible y confirma que Hostinger desplegó la versión actual de `api/register-driver.php`, no el backend antiguo que esperaba documentos adjuntos.

## Validación local

```bash
find api -name '*.php' -print0 | xargs -0 -n1 php -l
node --check assets/app.js
```

## Captación v2
- Enlaces por promotora/línea: https://higodriver.com/?ref=brion-linea-01 (slug de hasta 48 caracteres). Solo atribución, no autorización.
- El portal permite recuperar por correo el enlace vencido desde /status/; nunca devuelve el token al consultante. No comparte recaudos por WhatsApp.
- Dependencia de despliegue: Higo App debe tener la migración 20261225022000_driver_capture_progress y endpoints driver-application-progress.php y driver-application-resend.php **antes** de publicar este portal. Conservar el código antiguo hasta ese punto. Verificar flujo en staging/QA y luego realizar smoke en producción sin enviar correos de prueba no autorizados.
- Las pruebas son sintéticas. npm innecesario: node --test tests/capture-progress.test.mjs, node --check assets/app.js y assets/documents.js, php -l api/register-driver.php.
