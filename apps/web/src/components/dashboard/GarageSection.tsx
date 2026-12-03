"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ENGINE_TYPES,
  type CarMake,
  type CarModel,
  type EngineType,
  type GarageService,
  type GarageVehicle,
} from "@birlinq/api";
import { useGarage, type GarageActionError, type UseGarage } from "@birlinq/core";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { SectionLabel } from "@/components/dashboard/bits";
import { formatDay, formatYmd, todayYmd } from "@/components/business/dates";
import {
  SaveRow,
  type SectionFeedback,
} from "@/components/business/sections/shared";

type GarageForm = "setup" | "mileage" | "service";

/** Tags a write with the form that made it, so only that form shows the outcome. */
type Run = (write: () => Promise<boolean>) => Promise<boolean>;

/**
 * The garage of a car (backend D-037) with the basic service reminder
 * (D-050): catalogue model, engine, odometer, and when the next service is
 * due. Owner-only — nothing here is part of the public scan page. Three
 * writers over one hook, the way the account page does it: the outcome is
 * remembered with the form that wrote last, the other two stay quiet.
 */
export function GarageSection({
  entityId,
  onModelChanged,
}: {
  entityId: string;
  /**
   * Fired after a model is saved: the backend also rewrites `make`/`model`
   * on the vehicle profile, so the page above re-reads the entity.
   */
  onModelChanged?: () => void;
}) {
  const t = useTranslations("dashboard");
  const garage = useGarage(entityId);
  const [editing, setEditing] = useState(false);
  const [last, setLast] = useState<{
    form: GarageForm;
    feedback: SectionFeedback;
  } | null>(null);

  // The module is off on this backend: no section, not an error.
  if (garage.error === "disabled") return null;

  const feedbackFor = (form: GarageForm): SectionFeedback =>
    last?.form === form ? last.feedback : null;

  const runAs =
    (form: GarageForm): Run =>
    async (write) => {
      setLast(null);
      const ok = await write();
      setLast({ form, feedback: ok ? "saved" : "error" });
      return ok;
    };

  const showSetup = garage.garage === null || editing;

  return (
    <section>
      <SectionLabel>{t("garage.section")}</SectionLabel>
      <Card className="flex flex-col gap-4">
        <p className="text-[13px] text-muted-2">{t("garage.hint")}</p>

        {garage.loading && (
          <div className="flex justify-center py-4">
            <Spinner />
          </div>
        )}

        {!garage.loading && garage.error === "load" && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-danger">{t("garage.loadError")}</p>
            <Button variant="secondary" size="sm" onClick={garage.retry}>
              {t("garage.setup.retry")}
            </Button>
          </div>
        )}

        {!garage.loading && garage.error === null && showSetup && (
          <SetupForm
            garage={garage}
            current={garage.garage}
            feedback={feedbackFor("setup")}
            run={runAs("setup")}
            onSaved={() => {
              setEditing(false);
              onModelChanged?.();
            }}
            onCancel={garage.garage ? () => setEditing(false) : undefined}
          />
        )}

        {!garage.loading && garage.error === null && !showSetup && garage.garage && (
          <>
            <Summary
              vehicle={garage.garage}
              onChange={() => {
                setLast(null);
                setEditing(true);
              }}
            />
            <ServiceBlock service={garage.garage.service} />
            <div className="grid grid-cols-1 gap-4 border-t border-card-border pt-4 md:grid-cols-2">
              <MileageForm
                garage={garage}
                vehicle={garage.garage}
                feedback={feedbackFor("mileage")}
                run={runAs("mileage")}
              />
              <ServiceForm
                garage={garage}
                service={garage.garage.service}
                feedback={feedbackFor("service")}
                run={runAs("service")}
              />
            </div>
          </>
        )}
      </Card>
    </section>
  );
}

/** The one message for a failed write, from the hook's code. Field messages are shown by the inputs. */
function useWriteError(): (error: GarageActionError) => string {
  const t = useTranslations("dashboard.garage.errors");
  return (error) => {
    switch (error) {
      case "validation":
        return t("validation");
      case "notSetUp":
        return t("notSetUp");
      case "notApplicable":
        return t("notApplicable");
      case "rateLimited":
        return t("rateLimited");
      default:
        return t("save");
    }
  };
}

/**
 * The catalogue name as the backend writes it into the vehicle profile —
 * the Latin one. A make is a brand, so it is not translated (the Russian
 * `name_ru` exists for search, not for display), and the summary must read
 * the same as the vehicle card above it.
 */
function catalogName(item: CarMake | CarModel): string {
  return item.name;
}

/** Whole, non-negative kilometres, or null for an empty field; NaN for junk. */
function parseKm(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  return /^\d+$/.test(trimmed) ? Number.parseInt(trimmed, 10) : Number.NaN;
}

// ---------- Setup: make → model → engine → mileage ----------

function SetupForm({
  garage,
  current,
  feedback,
  run,
  onSaved,
  onCancel,
}: {
  garage: UseGarage;
  current: GarageVehicle | null;
  feedback: SectionFeedback;
  run: Run;
  onSaved: () => void;
  /** Present when there is a garage to go back to. */
  onCancel?: () => void;
}) {
  const t = useTranslations("dashboard.garage");
  const writeError = useWriteError();
  const [makeId, setMakeId] = useState(current?.car_make.id ?? "");
  const [modelId, setModelId] = useState(current?.car_model.id ?? "");
  const [engine, setEngine] = useState<EngineType>(
    current?.engine_type ?? "petrol"
  );
  const [mileage, setMileage] = useState(
    current?.mileage_km != null ? String(current.mileage_km) : ""
  );
  const [localError, setLocalError] = useState<"model" | "mileage" | null>(null);
  const [saving, setSaving] = useState(false);

  const { loadMakes, loadModels } = garage;
  useEffect(() => {
    void loadMakes();
  }, [loadMakes]);
  useEffect(() => {
    if (makeId) void loadModels(makeId);
  }, [makeId, loadModels]);

  const pickMake = (id: string) => {
    setMakeId(id);
    setModelId("");
    setLocalError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!modelId) {
      setLocalError("model");
      return;
    }
    const km = parseKm(mileage);
    if (Number.isNaN(km)) {
      setLocalError("mileage");
      return;
    }
    setLocalError(null);
    setSaving(true);
    const ok = await run(() =>
      garage.setup({
        car_model_id: modelId,
        engine_type: engine,
        mileage_km: km,
      })
    );
    setSaving(false);
    if (ok) onSaved();
  };

  const failed = feedback === "error";
  const fieldError = (key: string) =>
    failed ? (garage.fieldErrors[key] ?? null) : null;
  const catalogFailed = garage.makesError || garage.modelsError;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div>
        <p className="text-[14px] font-semibold">{t("setup.title")}</p>
        <p className="mt-0.5 text-[12px] text-muted-2">{t("setup.hint")}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          label={t("setup.make")}
          value={makeId}
          onChange={(e) => pickMake(e.target.value)}
          disabled={garage.makesLoading || garage.busy !== null}
          error={fieldError("car_make_id")}
        >
          <option value="">{t("setup.makePlaceholder")}</option>
          {garage.makes.map((m) => (
            <option key={m.id} value={m.id}>
              {catalogName(m)}
            </option>
          ))}
        </Select>
        <Select
          label={t("setup.model")}
          value={modelId}
          onChange={(e) => {
            setModelId(e.target.value);
            setLocalError(null);
          }}
          disabled={!makeId || garage.modelsLoading || garage.busy !== null}
          error={
            localError === "model"
              ? t("setup.modelRequired")
              : fieldError("car_model_id")
          }
        >
          <option value="">
            {makeId ? t("setup.modelPlaceholder") : t("setup.modelFirst")}
          </option>
          {garage.models.map((m) => (
            <option key={m.id} value={m.id}>
              {catalogName(m)}
            </option>
          ))}
        </Select>
        <Select
          label={t("setup.engine")}
          value={engine}
          onChange={(e) => setEngine(e.target.value as EngineType)}
          disabled={garage.busy !== null}
          error={fieldError("engine_type")}
        >
          {ENGINE_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`engine.${type}`)}
            </option>
          ))}
        </Select>
        <Input
          label={t("setup.mileage")}
          value={mileage}
          onChange={(e) => {
            setMileage(e.target.value.replace(/\D/g, ""));
            setLocalError(null);
          }}
          inputMode="numeric"
          maxLength={7}
          hint={t("setup.mileageHint")}
          error={
            localError === "mileage"
              ? t("mileage.required")
              : fieldError("mileage_km")
          }
          disabled={garage.busy !== null}
        />
      </div>
      {catalogFailed && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-[13px] text-danger">{t("setup.catalogError")}</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (garage.makesError) void garage.loadMakes();
              if (garage.modelsError && makeId) void garage.loadModels(makeId);
            }}
          >
            {t("setup.retry")}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <SaveRow
          label={t("setup.save")}
          loading={saving}
          disabled={garage.busy !== null && !saving}
          feedback={feedback}
          savedMessage={t("saved")}
          errorMessage={failed ? writeError(garage.actionError) : null}
        />
        {onCancel && (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            {t("setup.cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}

// ---------- Summary ----------

function Summary({
  vehicle,
  onChange,
}: {
  vehicle: GarageVehicle;
  onChange: () => void;
}) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  return (
    <div className="flex flex-col">
      <Row label={t("garage.summary.model")}>
        {catalogName(vehicle.car_make)} {catalogName(vehicle.car_model)}
      </Row>
      <Row label={t("garage.summary.engine")}>
        {t(`garage.engine.${vehicle.engine_type}`)}
      </Row>
      <Row label={t("garage.summary.mileage")}>
        {vehicle.mileage_km != null ? (
          <>
            {t("garage.summary.km", { n: vehicle.mileage_km.toLocaleString(locale) })}
            {vehicle.mileage_updated_at && (
              <span className="ml-2 text-muted-2">
                {t("garage.summary.updated", {
                  when: formatDay(vehicle.mileage_updated_at, locale),
                })}
              </span>
            )}
          </>
        ) : (
          <span className="text-muted-2">{t("garage.summary.noMileage")}</span>
        )}
      </Row>
      <div className="pt-3">
        <Button type="button" variant="ghost" size="sm" onClick={onChange}>
          {t("garage.setup.change")}
        </Button>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-card-border py-2.5 text-[13px]">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="min-w-0 text-right text-white">{children}</span>
    </div>
  );
}

// ---------- The reminder ----------

type ServiceState = "unknown" | "ok" | "due" | "overdue";

/**
 * What the computed block says. `is_due` is the server's verdict; the
 * client only picks the wording — overdue once the odometer has passed the
 * due point, due when the date or the exact kilometre has been reached.
 */
function serviceState(s: GarageService): ServiceState {
  if (s.last_service_on === null && s.last_service_mileage_km === null) {
    return "unknown";
  }
  if (s.is_due) {
    return s.km_to_service !== null && s.km_to_service < 0 ? "overdue" : "due";
  }
  return "ok";
}

/**
 * The status is a sentence ("1 500 km to service"), so it is set as toned
 * text, not as a Badge: badges are uppercase by design and a sentence in
 * caps is shouting, not status.
 */
const STATE_TONE: Record<ServiceState, string> = {
  unknown: "text-muted",
  ok: "text-success",
  due: "text-warn",
  overdue: "text-danger",
};

function ServiceBlock({ service }: { service: GarageService }) {
  const t = useTranslations("dashboard.garage.service");
  const locale = useLocale();
  const state = serviceState(service);
  const km = (n: number) => n.toLocaleString(locale);

  const statusText = (() => {
    switch (state) {
      case "unknown":
        return t("status.unknown");
      case "due":
        return t("status.due");
      case "overdue":
        return t("status.overdue", { n: km(-(service.km_to_service ?? 0)) });
      default:
        return service.km_to_service !== null
          ? t("status.ok", { n: km(service.km_to_service) })
          : t("status.okDate", {
              date: service.next_service_on
                ? formatYmd(service.next_service_on, locale)
                : t("none"),
            });
    }
  })();

  const withKm = (date: string | null, atKm: number | null, join: "atKm" | "orAtKm") => {
    const parts: string[] = [];
    if (date) parts.push(formatYmd(date, locale));
    if (atKm !== null) parts.push(t(date ? join : "atKm", { n: km(atKm) }));
    return parts.length > 0 ? parts.join(" ") : t("none");
  };

  return (
    <div className="flex flex-col gap-3 rounded-(--radius-card) border border-card-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[14px] font-semibold">{t("title")}</p>
        <p className={`text-[13px] font-semibold ${STATE_TONE[state]}`}>
          {statusText}
        </p>
      </div>
      {state !== "unknown" && (
        <div className="flex flex-col">
          <Row label={t("last")}>
            {withKm(service.last_service_on, service.last_service_mileage_km, "atKm")}
          </Row>
          <Row label={t("next")}>
            {withKm(service.next_service_on, service.next_service_mileage_km, "orAtKm")}
          </Row>
        </div>
      )}
      {state === "unknown" && (
        <p className="text-[12px] text-muted-2">{t("rule")}</p>
      )}
    </div>
  );
}

// ---------- Odometer ----------

function MileageForm({
  garage,
  vehicle,
  feedback,
  run,
}: {
  garage: UseGarage;
  vehicle: GarageVehicle;
  feedback: SectionFeedback;
  run: Run;
}) {
  const t = useTranslations("dashboard.garage");
  const writeError = useWriteError();
  const [value, setValue] = useState(
    vehicle.mileage_km != null ? String(vehicle.mileage_km) : ""
  );
  const [dirty, setDirty] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!dirty) {
      setValue(vehicle.mileage_km != null ? String(vehicle.mileage_km) : "");
    }
  }, [vehicle.mileage_km, dirty]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const km = parseKm(value);
    if (km === null || Number.isNaN(km)) {
      setLocalError(t("mileage.required"));
      return;
    }
    setLocalError(null);
    setSaving(true);
    const ok = await run(() => garage.updateMileage(km));
    if (ok) setDirty(false);
    setSaving(false);
  };

  const failed = feedback === "error";

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <p className="text-[14px] font-semibold">{t("mileage.title")}</p>
      <Input
        label={t("mileage.field")}
        value={value}
        onChange={(e) => {
          setValue(e.target.value.replace(/\D/g, ""));
          setDirty(true);
          setLocalError(null);
        }}
        inputMode="numeric"
        maxLength={7}
        error={localError ?? (failed ? (garage.fieldErrors.mileage_km ?? null) : null)}
        disabled={garage.busy !== null && garage.busy !== "mileage"}
      />
      <SaveRow
        label={t("mileage.save")}
        loading={saving}
        disabled={garage.busy !== null && !saving}
        feedback={dirty ? null : feedback}
        savedMessage={t("saved")}
        errorMessage={failed ? writeError(garage.actionError) : null}
      />
    </form>
  );
}

// ---------- Last service ----------

function ServiceForm({
  garage,
  service,
  feedback,
  run,
}: {
  garage: UseGarage;
  service: GarageService;
  feedback: SectionFeedback;
  run: Run;
}) {
  const t = useTranslations("dashboard.garage");
  const writeError = useWriteError();
  const [date, setDate] = useState(service.last_service_on ?? "");
  const [km, setKm] = useState(
    service.last_service_mileage_km != null
      ? String(service.last_service_mileage_km)
      : ""
  );
  const [dirty, setDirty] = useState(false);
  const [localError, setLocalError] = useState<{ date?: string; km?: string }>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!dirty) {
      setDate(service.last_service_on ?? "");
      setKm(
        service.last_service_mileage_km != null
          ? String(service.last_service_mileage_km)
          : ""
      );
    }
  }, [service.last_service_on, service.last_service_mileage_km, dirty]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const next: { date?: string; km?: string } = {};
    if (!date) next.date = t("service.form.dateRequired");
    else if (date > todayYmd()) next.date = t("service.form.dateFuture");
    const parsedKm = parseKm(km);
    if (Number.isNaN(parsedKm)) next.km = t("mileage.required");
    setLocalError(next);
    if (next.date || next.km) return;

    setSaving(true);
    const ok = await run(() =>
      garage.setService({
        last_service_on: date,
        last_service_mileage_km: parsedKm,
      })
    );
    if (ok) setDirty(false);
    setSaving(false);
  };

  const failed = feedback === "error";
  const serverError = (key: string) =>
    failed ? (garage.fieldErrors[key] ?? null) : null;
  const disabled = garage.busy !== null && garage.busy !== "service";

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <p className="text-[14px] font-semibold">{t("service.form.title")}</p>
      <Input
        label={t("service.form.date")}
        type="date"
        value={date}
        onChange={(e) => {
          setDate(e.target.value);
          setDirty(true);
          setLocalError({});
        }}
        max={todayYmd()}
        error={localError.date ?? serverError("last_service_on")}
        disabled={disabled}
      />
      <Input
        label={t("service.form.mileage")}
        value={km}
        onChange={(e) => {
          setKm(e.target.value.replace(/\D/g, ""));
          setDirty(true);
          setLocalError({});
        }}
        inputMode="numeric"
        maxLength={7}
        hint={t("service.form.mileageHint")}
        error={localError.km ?? serverError("last_service_mileage_km")}
        disabled={disabled}
      />
      <SaveRow
        label={t("service.form.save")}
        loading={saving}
        disabled={garage.busy !== null && !saving}
        feedback={dirty ? null : feedback}
        savedMessage={t("saved")}
        errorMessage={failed ? writeError(garage.actionError) : null}
      />
    </form>
  );
}
