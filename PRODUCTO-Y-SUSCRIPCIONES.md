# Producto y suscripciones

## Canal del producto

- Neni's App se distribuye por la web como PWA.
- La app Flutter `nenis-app/` y los empaques nativos quedan guardados por tiempo indefinido; no se generan releases ni se publican.
- Mantener los archivos móviles en su lugar. No migrarlos ni eliminarlos sin una instrucción nueva.

## Cobro

- La suscripción de cada vendedora se cobra con Mercado Pago usando las credenciales de la plataforma.
- Los pagos de pedidos usan la cuenta Mercado Pago independiente de cada negocio.
- Mercado Pago tokeniza los datos de tarjeta. La API recibe el token; Neni's App no guarda PAN ni CVV.
- La confirmación de pago y el estado del acceso se determinan en el backend y sus webhooks verificados. Una bandera cambiada en el navegador nunca concede acceso.
- El API vuelve a validar cada operación y cada llamada SignalR usando el negocio activo; una conexión abierta se cierra al intentar operar después de que el plan cambie a solo lectura o bloqueado.

## Acceso cuando falla la renovación

El backend aplica la política por negocio, usando UTC:

1. **0–24 horas:** acceso normal y aviso persistente.
2. **24–72 horas:** solo lectura. Se bloquean altas, cambios, cobros iniciados desde la tienda y conexiones SignalR.
3. **Desde 72 horas:** acceso de la tienda bloqueado. Solo quedan disponibles la lectura de estado necesaria para mostrar la recuperación y las acciones de suscripción/pago.

Mercado Pago debe confirmar un cobro aprobado para reactivar una cuenta en mora. Actualizar una tarjeta o cambiar el plan por sí solo no quita el bloqueo. La ventana de solo lectura se configura con `Subscriptions:PastDueReadOnlyAfterHours` (24 por defecto); `Subscriptions:PastDueGraceDays` controla el bloqueo total (3 días por defecto).

Una suscripción nueva queda bloqueada hasta que Mercado Pago confirme el primer cobro. Repetir webhooks o registrar otra tarjeta no reinicia las horas de gracia de una suscripción vencida.

Las rutas de recuperación se marcan explícitamente con `AllowSubscriptionRecovery`. No usar esa marca en edición de tienda, pagos de pedidos, cuentas bancarias ni operaciones de negocio.
