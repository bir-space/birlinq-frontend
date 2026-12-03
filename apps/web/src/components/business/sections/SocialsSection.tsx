"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { LIMITS, type Entity, type SocialLink } from "@birlinq/api";
import { Input } from "@/components/ui/Input";
import {
  SocialsEditor,
  cleanSocials,
  socialsIssues,
} from "@/components/forms/SocialsEditor";
import {
  SaveRow,
  Section,
  orNull,
  useWriteError,
  type SectionProps,
} from "./shared";

interface SocialsForm {
  /** Handle without "@" — a dedicated contact field on the wire. */
  instagram: string;
  /** Full profile URL — a dedicated contact field on the wire. */
  linkedin: string;
  /** The networks without a field of their own, as platform + URL rows. */
  links: SocialLink[];
}

function fromEntity(entity: Entity): SocialsForm {
  const p = entity.contact_profile;
  return {
    instagram: p?.instagram ?? "",
    linkedin: p?.linkedin ?? "",
    links: (p?.socials ?? []).map((l) => ({ ...l })),
  };
}

/**
 * Every social profile of the card in one place (FE-017): Instagram and
 * LinkedIn — contact fields on the wire, social profiles to the owner — and
 * the extra networks, up to eight links, one per platform, https on the
 * platform's host. One PUT writes all three; the fields this form does not
 * carry are left untouched by the backend.
 */
export function SocialsSection({ card, entity, feedback, run }: SectionProps) {
  const t = useTranslations("cards");
  const writeError = useWriteError();
  const [form, setForm] = useState<SocialsForm>(() => fromEntity(entity));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!dirty) setForm(fromEntity(entity));
  }, [entity, dirty]);

  const update = (patch: Partial<SocialsForm>) => {
    setForm((cur) => ({ ...cur, ...patch }));
    setDirty(true);
  };

  const blocked = Object.keys(socialsIssues(form.links)).length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || blocked) return;
    setSaving(true);
    const clean = cleanSocials(form.links);
    // An empty list is sent as null: the backend treats [] as hidden anyway,
    // and null is what a cleared field looks like everywhere else on PUT.
    const ok = await run(() =>
      card.saveContact({
        instagram: orNull(form.instagram.replace(/^@/, "")),
        linkedin: orNull(form.linkedin),
        socials: clean.length > 0 ? clean : null,
      })
    );
    if (ok) setDirty(false);
    setSaving(false);
  };

  const failed = feedback === "error";
  const fieldError = (key: string) =>
    failed ? (card.fieldErrors[key] ?? null) : null;

  return (
    <Section id="socials" title={t("sections.socials")} hint={t("socials.hint")}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label={t("socials.fields.instagram")}
            value={form.instagram}
            onChange={(e) => update({ instagram: e.target.value })}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={LIMITS.contactInstagram}
            hint={t("socials.hints.instagram")}
            error={fieldError("instagram")}
          />
          <Input
            label={t("socials.fields.linkedin")}
            type="url"
            inputMode="url"
            value={form.linkedin}
            onChange={(e) => update({ linkedin: e.target.value })}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={LIMITS.contactLinkedin}
            hint={t("socials.hints.linkedin")}
            error={fieldError("linkedin")}
          />
        </div>
        <div className="border-t border-card-border pt-4">
          <p className="mb-3 text-[13px] font-medium text-muted">
            {t("socials.more", { n: LIMITS.socialsMax })}
          </p>
          <SocialsEditor
            value={form.links}
            onChange={(next) => update({ links: next })}
            disabled={card.busy !== null}
            fieldErrors={failed ? card.fieldErrors : {}}
          />
        </div>
        <SaveRow
          label={t("socials.save")}
          loading={saving}
          disabled={blocked || (card.busy !== null && !saving)}
          feedback={dirty ? null : feedback}
          savedMessage={t("edit.saved")}
          errorMessage={failed ? writeError(card.actionError) : null}
        />
      </form>
    </Section>
  );
}
