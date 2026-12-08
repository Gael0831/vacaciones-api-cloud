CREATE TABLE IF NOT EXISTS public.descuentos_vacaciones (
    empleado_id integer NOT NULL REFERENCES public.dias_libres(id),
    solicitud_id text NOT NULL,
    dias_solicitados smallint NOT NULL CHECK (dias_solicitados > 0),
    saldo_resultante smallint NOT NULL CHECK (saldo_resultante >= 0),
    creado_en timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (empleado_id, solicitud_id)
);
