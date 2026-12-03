"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiRequestError,
  ErrorCode,
  isValidationError,
  type CarMake,
  type CarModel,
  type GarageVehicle,
  type SetGarageServiceRequest,
  type UpsertGarageRequest,
} from "@birlinq/api";
import { useApi } from "@birlinq/platform";
import {
  detailsToFieldErrors,
  type FieldErrors,
} from "../shared/field-errors";

/**
 * `disabled` is 404 MODULE_DISABLED: the backend runs without the garage
 * module, so the view hides the section rather than showing an error.
 */
export type GarageLoadError = "load" | "disabled" | null;

/** Which write is in flight; the view disables that form only. */
export type GarageBusy = "setup" | "mileage" | "service" | null;

/**
 * Codes, not text. `notSetUp` is 404 GARAGE_NOT_SET_UP on a mileage or
 * service write made before a model was chosen — the hook drops its stale
 * copy so the view falls back to the setup form. `validation` comes with
 * `fieldErrors` (`mileage_km`, `last_service_on`, `car_model_id`, …).
 */
export type GarageActionError =
  | "save"
  | "validation"
  | "notSetUp"
  | "notApplicable"
  | "rateLimited"
  | null;

export interface UseGarage {
  /** Null until the owner has chosen a model, or while loading. */
  garage: GarageVehicle | null;
  loading: boolean;
  error: GarageLoadError;
  busy: GarageBusy;
  actionError: GarageActionError;
  /** Field messages of the last 422, cleared by the next action. */
  fieldErrors: FieldErrors;
  retry: () => void;
  clearActionError: () => void;

  /** The catalogue makes, once `loadMakes` has run; empty before. */
  makes: CarMake[];
  makesLoading: boolean;
  makesError: boolean;
  /** GET /garage/catalog/makes, once per hook — call when the setup form opens. */
  loadMakes: () => Promise<void>;
  /** The models of the make last asked for; empty before. */
  models: CarModel[];
  modelsLoading: boolean;
  modelsError: boolean;
  /** GET /garage/catalog/makes/{id}/models; cached per make for the hook's lifetime. */
  loadModels: (makeId: string) => Promise<void>;

  /** PUT /entities/{id}/garage — choose the model, engine and odometer; resolves true on success. */
  setup: (body: UpsertGarageRequest) => Promise<boolean>;
  /** PATCH /entities/{id}/garage/mileage. */
  updateMileage: (mileageKm: number) => Promise<boolean>;
  /** PATCH /entities/{id}/garage/service — the last service; the next one comes back computed. */
  setService: (body: SetGarageServiceRequest) => Promise<boolean>;
}

interface Failure {
  error: GarageActionError;
  fieldErrors: FieldErrors;
}

function mapWriteError(err: unknown): Failure {
  if (err instanceof ApiRequestError) {
    if (isValidationError(err)) {
      return {
        error: "validation",
        fieldErrors: detailsToFieldErrors(err.details),
      };
    }
    if (err.code === ErrorCode.GarageNotSetUp) {
      return { error: "notSetUp", fieldErrors: {} };
    }
    if (err.code === ErrorCode.GarageNotApplicable) {
      return { error: "notApplicable", fieldErrors: {} };
    }
    if (err.status === 429) return { error: "rateLimited", fieldErrors: {} };
  }
  return { error: "save", fieldErrors: {} };
}

/**
 * The garage of one car entity (backend D-037, basic service D-050): load
 * once, then the setup, odometer and last-service forms write through here.
 * Every write returns the whole `garage`, so the computed service block is
 * always the server's, never derived on the client.
 *
 * The catalogue is loaded on demand — most visits only read the summary —
 * and cached for the hook's lifetime; the makes list is small and stable.
 */
export function useGarage(entityId: string): UseGarage {
  const api = useApi();

  const [garage, setGarage] = useState<GarageVehicle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<GarageLoadError>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<GarageBusy>(null);
  const [actionError, setActionError] = useState<GarageActionError>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [makes, setMakes] = useState<CarMake[]>([]);
  const [makesLoading, setMakesLoading] = useState(false);
  const [makesError, setMakesError] = useState(false);
  const [models, setModels] = useState<CarModel[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState(false);
  const makesLoaded = useRef(false);
  const modelsCache = useRef(new Map<string, CarModel[]>());
  // The make whose models the view wants right now, so a slow answer for a
  // make it has since left never overwrites the current list.
  const wantedMake = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const { garage: loaded } = await api.garage.get(entityId);
        if (!cancelled) setGarage(loaded);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof ApiRequestError &&
            err.code === ErrorCode.ModuleDisabled
            ? "disabled"
            : "load"
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, entityId, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const clearActionError = useCallback(() => {
    setActionError(null);
    setFieldErrors({});
  }, []);

  const loadMakes = useCallback(async () => {
    if (makesLoaded.current || makesLoading) return;
    setMakesLoading(true);
    setMakesError(false);
    try {
      const list = await api.garage.makes();
      makesLoaded.current = true;
      setMakes(list);
    } catch {
      setMakesError(true);
    } finally {
      setMakesLoading(false);
    }
  }, [api, makesLoading]);

  const loadModels = useCallback(
    async (makeId: string) => {
      wantedMake.current = makeId;
      const cached = modelsCache.current.get(makeId);
      if (cached) {
        setModels(cached);
        setModelsError(false);
        return;
      }
      setModels([]);
      setModelsLoading(true);
      setModelsError(false);
      try {
        const list = await api.garage.models(makeId);
        modelsCache.current.set(makeId, list);
        if (wantedMake.current === makeId) setModels(list);
      } catch {
        if (wantedMake.current === makeId) setModelsError(true);
      } finally {
        if (wantedMake.current === makeId) setModelsLoading(false);
      }
    },
    [api]
  );

  /** Shared tail of every write: swap in the returned garage. */
  const runWrite = useCallback(
    async (
      kind: GarageBusy,
      call: () => Promise<{ garage: GarageVehicle }>
    ) => {
      if (busy !== null) return false;
      setBusy(kind);
      clearActionError();
      try {
        const { garage: next } = await call();
        setGarage(next);
        return true;
      } catch (err) {
        const failure = mapWriteError(err);
        setActionError(failure.error);
        setFieldErrors(failure.fieldErrors);
        // The server says there is nothing to update: our copy is stale.
        if (failure.error === "notSetUp") setGarage(null);
        return false;
      } finally {
        setBusy(null);
      }
    },
    [busy, clearActionError]
  );

  const setup = useCallback(
    (body: UpsertGarageRequest) =>
      runWrite("setup", () => api.garage.upsert(entityId, body)),
    [api, entityId, runWrite]
  );

  const updateMileage = useCallback(
    (mileageKm: number) =>
      runWrite("mileage", () => api.garage.updateMileage(entityId, mileageKm)),
    [api, entityId, runWrite]
  );

  const setService = useCallback(
    (body: SetGarageServiceRequest) =>
      runWrite("service", () => api.garage.setService(entityId, body)),
    [api, entityId, runWrite]
  );

  return {
    garage,
    loading,
    error,
    busy,
    actionError,
    fieldErrors,
    retry,
    clearActionError,
    makes,
    makesLoading,
    makesError,
    loadMakes,
    models,
    modelsLoading,
    modelsError,
    loadModels,
    setup,
    updateMileage,
    setService,
  };
}
