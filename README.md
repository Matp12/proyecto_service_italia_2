# proyecto_service_italia
app para mejor control del stock

## Datos compartidos entre dispositivos

Los productos, pedidos y tandas se guardan en una base Postgres y todos los dispositivos ven lo mismo
(la pantalla se actualiza sola cada 5 segundos y al volver a la pestaña).

### Configuración en Vercel

1. En el proyecto de Vercel: **Storage → Marketplace → Neon → Install**. Conectala al proyecto
   (Production y Preview). Vercel agrega la variable `DATABASE_URL` automáticamente.
2. En **Settings → Environment Variables** agregá `APP_PASSWORD` con la contraseña compartida del equipo.
3. Hacé un redeploy. Las tablas se crean solas la primera vez que se usa la app.

### Primer ingreso

Al entrar por primera vez desde un navegador que tenía datos de la versión anterior (guardados solo en
ese dispositivo), aparece un aviso para **subirlos** al sistema compartido. No se borra nada del navegador.
Hacelo desde un solo dispositivo: los datos que ya existen en el sistema no se duplican ni se pisan.

### Desarrollo local

```bash
cp .env.example .env.local   # completá DATABASE_URL y APP_PASSWORD
npm install
npm run dev
```

Sin `APP_PASSWORD` la API queda abierta en desarrollo local, pero en producción se rechaza.
