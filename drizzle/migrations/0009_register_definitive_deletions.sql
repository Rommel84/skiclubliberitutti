CREATE OR REPLACE FUNCTION public.register_apply_deletions(d jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE k text;
BEGIN
  IF jsonb_typeof(d->'del') IS DISTINCT FROM 'object' THEN RETURN d; END IF;
  FOREACH k IN ARRAY ARRAY['ses','ath','gare','vans'] LOOP
    IF jsonb_typeof(d->k)='array' THEN
      d := jsonb_set(d, ARRAY[k], COALESCE((SELECT jsonb_agg(x ORDER BY n) FROM jsonb_array_elements(d->k) WITH ORDINALITY AS t(x,n) WHERE NOT ((d->'del') ? COALESCE(x->>'id',''))), '[]'::jsonb));
    END IF;
  END LOOP;
  RETURN d;
END $$;
REVOKE ALL ON FUNCTION public.register_apply_deletions(jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_register(new_data jsonb) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v bigint;
BEGIN
  IF NOT public.is_coach_approved() THEN RAISE EXCEPTION 'not approved'; END IF;
  IF jsonb_typeof(new_data)<>'object' THEN RAISE EXCEPTION 'invalid data'; END IF;
  new_data := public.register_apply_deletions(new_data);
  INSERT INTO public.register_state(id,data,version,updated_at) VALUES(1,new_data,1,now())
  ON CONFLICT (id) DO UPDATE SET data=excluded.data, version=register_state.version+1, updated_at=now() RETURNING version INTO v;
  RETURN v;
END $$;

CREATE OR REPLACE FUNCTION public.save_register_if(new_data jsonb, base_version bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v bigint; cur bigint;
BEGIN
  IF NOT public.is_coach_approved() THEN RAISE EXCEPTION 'not approved'; END IF;
  IF jsonb_typeof(new_data)<>'object' THEN RAISE EXCEPTION 'invalid data'; END IF;
  new_data := public.register_apply_deletions(new_data);
  UPDATE public.register_state SET data=new_data, version=version+1, updated_at=now() WHERE id=1 AND version=base_version RETURNING version INTO v;
  IF v IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'version',v); END IF;
  SELECT version INTO cur FROM public.register_state WHERE id=1;
  IF cur IS NULL THEN
    INSERT INTO public.register_state(id,data,version,updated_at) VALUES(1,new_data,1,now()) ON CONFLICT (id) DO NOTHING RETURNING version INTO v;
    IF v IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'version',v); END IF;
    SELECT version INTO cur FROM public.register_state WHERE id=1;
  END IF;
  RETURN jsonb_build_object('ok',false,'version',cur);
END $$;