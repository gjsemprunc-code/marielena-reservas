# Marielena Molero · Nails Beauty — Reservas

Página de reservas en línea del salón, con panel de administración.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Página pública: servicios y formulario de reserva |
| `admin.html` | Panel privado: ver citas, cancelar, bloquear días/horas, agregar citas |
| `js/config.js` | **Lo que se edita normalmente:** servicios, duración, precios, horarios, WhatsApp |
| `js/reservas.js` | Lógica de la página pública |
| `js/admin.js` | Lógica del panel |
| `css/estilos.css` | Estilos |
| `database.rules.json` | Reglas de seguridad de Firebase |
| `reservas.html` | Redirige a `index.html` (para enlaces antiguos) |

## Cambiar precios, duraciones u horarios

Abre `js/config.js` y edita el bloque `SALON`:

- `precio: null` muestra "Consultar precio". Para mostrar un precio, escribe por ejemplo `precio: '$15'`.
- `duracion` está en horas (1, 2, 3…). Un servicio de 2 horas ocupa dos horas seguidas en la agenda.
- `horarios`: apertura y cierre por día. `cierre` es la hora en la que debe terminar la última cita. `null` = cerrado.

## Configuración en Firebase (una sola vez)

1. **Reglas de seguridad:** Firebase Console → Realtime Database → *Reglas* → pega el contenido de `database.rules.json` → *Publicar*.
2. **Activar inicio de sesión:** Authentication → *Sign-in method* → activa **Correo electrónico/contraseña**.
3. **Crear la cuenta de Marielena:** Authentication → *Users* → *Agregar usuario* (correo y contraseña). Copia su **UID**.
4. **Darle permisos de administradora:** Realtime Database → *Datos* → en la raíz añade `admins` → dentro, una clave con el **UID** y valor `true`.
5. Entra a `admin.html` con ese correo y contraseña. Al entrar por primera vez, las reservas del sistema anterior se convierten solas al formato nuevo.

## Publicar con GitHub Pages

Settings → Pages → *Source: Deploy from a branch* → rama `main`, carpeta `/ (root)` → *Save*.
La página quedará en `https://gjsemprunc-code.github.io/marielena-reservas/` y el panel en `.../admin.html`.

## Cómo se guardan los datos

```
ocupados/AAAA-MM-DD/HH:00 = id de reserva | "bloqueado"   (público: solo dice qué horas están tomadas)
bloqueos/AAAA-MM-DD       = true                          (público: días cerrados)
reservas/AAAA-MM-DD/id    = { nombre, telefono, servicio, hora, duracion, timestamp }   (solo administradoras)
admins/UID                = true
```

Las reglas impiden que alguien borre o cambie reservas, que reserve una hora ya ocupada o que lea los datos de las clientas.
