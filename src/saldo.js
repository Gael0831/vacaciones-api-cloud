export async function consultarSaldo(pool, email, diasSolicitados) {
  const { rows: [empleado] } = await pool.query(
    'SELECT id, email, vacation_days, sick_days FROM public.dias_libres WHERE email = $1',
    [email],
  );

  if (!empleado) {
    return {
      encontrado: false,
      puedeContinuar: false,
      vacation_days: 0,
      message: 'El correo no tiene un saldo registrado.',
    };
  }

  const puedeContinuar = empleado.vacation_days >= diasSolicitados;
  return {
    ...empleado,
    encontrado: true,
    diasSolicitados,
    puedeContinuar,
    message: puedeContinuar
      ? 'Saldo suficiente para continuar.'
      : `Solicitaste ${diasSolicitados} días. Tienes ${empleado.vacation_days} disponibles.`,
  };
}

export async function descontarSaldo(pool, { email, diasSolicitados, solicitudId }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const resultado = await aplicarDescuento(client, { email, diasSolicitados, solicitudId });
    await client.query('COMMIT');
    return resultado;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function aplicarDescuento(client, { email, diasSolicitados, solicitudId }) {
  const { rows: [empleado] } = await client.query(
    'SELECT id, email, vacation_days, sick_days FROM public.dias_libres WHERE email = $1 FOR UPDATE',
    [email],
  );
  if (!empleado) return { status: 404, body: { message: 'El correo no tiene un saldo registrado.' } };

  const { rows: [descuento] } = await client.query(
    'SELECT dias_solicitados, saldo_resultante FROM public.descuentos_vacaciones WHERE empleado_id = $1 AND solicitud_id = $2',
    [empleado.id, solicitudId],
  );
  if (descuento) {
    if (descuento.dias_solicitados !== diasSolicitados) {
      return { status: 409, body: { message: 'El identificador ya se usó con otra cantidad de días.' } };
    }
    return {
      status: 200,
      body: {
        ...empleado,
        vacation_days: descuento.saldo_resultante,
        diasSolicitados,
        solicitudId,
        aplicadoAnteriormente: true,
      },
    };
  }

  if (empleado.vacation_days < diasSolicitados) {
    return {
      status: 409,
      body: {
        message: 'El saldo disponible cambió antes de la aprobación.',
        vacation_days: empleado.vacation_days,
      },
    };
  }

  const { rows: [actualizado] } = await client.query(
    'UPDATE public.dias_libres SET vacation_days = vacation_days - $2::integer WHERE id = $1 RETURNING id, email, vacation_days, sick_days',
    [empleado.id, diasSolicitados],
  );
  await client.query(
    'INSERT INTO public.descuentos_vacaciones (empleado_id, solicitud_id, dias_solicitados, saldo_resultante) VALUES ($1, $2, $3, $4)',
    [empleado.id, solicitudId, diasSolicitados, actualizado.vacation_days],
  );
  return {
    status: 200,
    body: { ...actualizado, diasSolicitados, solicitudId, aplicadoAnteriormente: false },
  };
}
