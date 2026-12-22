import {
  BUILDING_TYPES,
  CONDITIONS,
  type BuildingType,
  type Condition,
  type District,
} from '@smartestate/contracts';
import { useId, useRef, useState, type JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { useCurrentLocale } from '../../../shared/i18n/I18nProvider.js';
import { Button, cn, Heading } from '../../../shared/ui/index.js';
import {
  activeFilterCount,
  EARLIEST_YEAR,
  EMPTY_FILTERS,
  MAX_ROOMS,
  type ListingFilterValues,
} from '../model/filters.js';
import type { NumberRules } from '../model/number-field.js';
import { NumberRange } from './NumberRange.js';

const PRICE_RULES: NumberRules = { integer: true };
const ROOM_RULES: NumberRules = { integer: true, min: 1, max: MAX_ROOMS };
const AREA_RULES: NumberRules = { integer: false };
const YEAR_RULES: NumberRules = { integer: true, min: EARLIEST_YEAR };

export interface ListingFiltersProps {
  values: ListingFilterValues;
  districts: readonly District[];
  /** How many listings match, once that is known; named on the button that leads to them. */
  total?: number | undefined;
  onChange: (next: ListingFilterValues) => void;
}

/**
 * The filter panel.
 *
 * Every control writes through to the parent, which puts the result in the URL:
 * there is no Apply button, so the address bar and the results never disagree.
 * The typed numbers wait until typing pauses; see `NumberRange`.
 *
 * Below `lg` the panel stands above the results instead of beside them, and
 * open it is three screens tall, so there it starts folded. What is applied
 * stays visible either way, in the count on the button and in the chips.
 */
export function ListingFilters({
  values,
  districts,
  total,
  onChange,
}: ListingFiltersProps): JSX.Element {
  const { t } = useTranslation('listings');
  const locale = useCurrentLocale();
  const count = activeFilterCount(values);
  // Clearing also empties text that was never applied, which the URL knows
  // nothing about; giving the fields a new identity is what forgets it.
  const [resets, setResets] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const bodyId = useId();
  const toggle = useRef<HTMLButtonElement>(null);

  const set = <K extends keyof ListingFilterValues>(
    key: K,
    value: ListingFilterValues[K],
  ): void => {
    onChange({ ...values, [key]: value });
  };

  const toggleIn = <T extends string>(list: readonly T[], value: T): T[] =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  return (
    <form
      className="flex flex-col gap-6"
      aria-label={t('search.filtersLabel')}
      onSubmit={(event) => {
        // Submitting has nothing to do: every change is already applied.
        event.preventDefault();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading as="h2" size="sm" transform="none" className="max-lg:hidden">
          {t('search.filters')}
        </Heading>
        <Button
          ref={toggle}
          variant="outline"
          size="sm"
          aria-expanded={isOpen}
          aria-controls={bodyId}
          // Clear of the sticky header when focus scrolls back to it.
          className="scroll-mt-24 lg:hidden"
          iconEnd={
            <svg
              viewBox="0 0 12 12"
              aria-hidden
              className={cn('size-3 transition-transform', isOpen && 'rotate-180')}
            >
              <path
                d="M2 4l4 4 4-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          }
          onClick={() => {
            setIsOpen(!isOpen);
          }}
        >
          {count > 0 ? `${t('search.filters')} (${String(count)})` : t('search.filters')}
        </Button>
        {count > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setResets((times) => times + 1);
              onChange({ ...EMPTY_FILTERS, sort: values.sort });
            }}
          >
            {t('search.clear', { count })}
          </Button>
        )}
      </div>

      <div id={bodyId} className={cn('flex flex-col gap-6', !isOpen && 'max-lg:hidden')}>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-body text-sm font-medium text-text">
            {t('filters.price')}
          </legend>
          <NumberRange
            key={resets}
            minLabel={t('filters.priceMin')}
            maxLabel={t('filters.priceMax')}
            min={values.priceMin}
            max={values.priceMax}
            rules={PRICE_RULES}
            onCommit={(priceMin, priceMax) => {
              onChange({ ...values, priceMin, priceMax });
            }}
          />
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-body text-sm font-medium text-text">
            {t('filters.rooms')}
          </legend>
          <NumberRange
            key={resets}
            minLabel={t('filters.roomsMin')}
            maxLabel={t('filters.roomsMax')}
            min={values.roomsMin}
            max={values.roomsMax}
            rules={ROOM_RULES}
            onCommit={(roomsMin, roomsMax) => {
              onChange({ ...values, roomsMin, roomsMax });
            }}
          />
        </fieldset>

        <NumberRange
          key={`area-${String(resets)}`}
          minLabel={t('filters.areaMin')}
          maxLabel={t('filters.areaMax')}
          min={values.areaMin}
          max={values.areaMax}
          rules={AREA_RULES}
          onCommit={(areaMin, areaMax) => {
            onChange({ ...values, areaMin, areaMax });
          }}
        />

        <NumberRange
          key={`year-${String(resets)}`}
          minLabel={t('filters.yearMin')}
          min={values.yearMin}
          rules={YEAR_RULES}
          onCommit={(yearMin) => {
            onChange({ ...values, yearMin });
          }}
        />

        <CheckboxGroup
          legend={t('filters.districts')}
          items={districts.map((district) => ({
            value: district.slug,
            label: district.name[locale],
          }))}
          selected={values.districts}
          onToggle={(value) => {
            set('districts', toggleIn(values.districts, value));
          }}
        />

        <CheckboxGroup
          legend={t('filters.buildingType')}
          items={BUILDING_TYPES.map((type) => ({ value: type, label: t(`buildingType.${type}`) }))}
          selected={values.buildingTypes}
          onToggle={(value) => {
            set('buildingTypes', toggleIn(values.buildingTypes, value as BuildingType));
          }}
        />

        <CheckboxGroup
          legend={t('filters.condition')}
          items={CONDITIONS.map((condition) => ({
            value: condition,
            label: t(`condition.${condition}`),
          }))}
          selected={values.conditions}
          onToggle={(value) => {
            set('conditions', toggleIn(values.conditions, value as Condition));
          }}
        />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-body text-sm font-medium text-text">
            {t('filters.features')}
          </legend>
          <Switch
            label={t('filters.hasElevator')}
            checked={values.hasElevator}
            onToggle={() => {
              onChange({ ...values, hasElevator: !values.hasElevator, noElevator: false });
            }}
          />
          <Switch
            label={t('filters.hasParking')}
            checked={values.hasParking}
            onToggle={() => {
              onChange({ ...values, hasParking: !values.hasParking, noParking: false });
            }}
          />
          <Switch
            label={t('filters.docsVerified')}
            checked={values.docsVerified}
            onToggle={() => {
              set('docsVerified', !values.docsVerified);
            }}
          />
          <Switch
            label={t('filters.excludeGroundFloor')}
            checked={values.excludeGroundFloor}
            onToggle={() => {
              set('excludeGroundFloor', !values.excludeGroundFloor);
            }}
          />
          <Switch
            label={t('filters.excludeTopFloor')}
            checked={values.excludeTopFloor}
            onToggle={() => {
              set('excludeTopFloor', !values.excludeTopFloor);
            }}
          />
        </fieldset>

        <Button
          block
          className="lg:hidden"
          onClick={() => {
            setIsOpen(false);
            // This button is about to disappear, three screens down. Focus goes
            // back to the one that opened the panel, and the page with it.
            toggle.current?.focus();
          }}
        >
          {total === undefined || total === 0
            ? t('search.closeFilters')
            : t('search.showResults', { count: total })}
        </Button>
      </div>
    </form>
  );
}

interface CheckboxGroupProps {
  legend: string;
  items: readonly { value: string; label: string }[];
  selected: readonly string[];
  onToggle: (value: string) => void;
}

function CheckboxGroup({ legend, items, selected, onToggle }: CheckboxGroupProps): JSX.Element {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-body text-sm font-medium text-text">{legend}</legend>
      <div className="flex flex-col gap-2">
        {items.map((item) => (
          <Switch
            key={item.value}
            label={item.label}
            checked={selected.includes(item.value)}
            onToggle={() => {
              onToggle(item.value);
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

interface SwitchProps {
  label: string;
  checked: boolean;
  onToggle: () => void;
}

/** A plain checkbox: the native control brings its own keyboard and announcement behaviour. */
function Switch({ label, checked, onToggle }: SwitchProps): JSX.Element {
  return (
    <label className="flex cursor-pointer items-center gap-3 font-body text-sm text-text-secondary">
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        className="size-4 accent-[var(--se-color-accent)]"
      />
      {label}
    </label>
  );
}
