import { z } from 'zod';
import { IDescribeTsType, PropertiesTypes, TsTypes } from '../../layerMetadata';
import { IValidationConfigInfo } from '../decorators/fieldConfig/fieldConfig.decorator';

function unwrap(schema: z.ZodTypeAny): z.ZodTypeAny {
  let current = schema;
  while (current instanceof z.ZodOptional || current instanceof z.ZodNullable || current instanceof z.ZodDefault || current instanceof z.ZodEffects) {
    current = current instanceof z.ZodEffects ? (current._def.schema as z.ZodTypeAny) : (current._def.innerType as z.ZodTypeAny);
  }
  return current;
}

/**
 * Infers an `IDescribeTsType` mapping directly from a zod schema node, for the cases where the
 * zod type alone is unambiguous (primitives, and arrays of primitives).
 * Returns `undefined` for anything that needs an explicit `tsType` annotation to be generated
 * correctly (enums, nested objects/classes and arrays of those), mirroring the behaviour of the
 * class-based `getGraphQLMappings`, which skips fields with no resolvable ts-type mapping.
 */
export function inferZodTsType(schema: z.ZodTypeAny): IDescribeTsType | undefined {
  const unwrapped = unwrap(schema);

  if (unwrapped instanceof z.ZodString) {
    return TsTypes.STRING;
  }
  if (unwrapped instanceof z.ZodNumber) {
    return TsTypes.NUMBER;
  }
  if (unwrapped instanceof z.ZodBoolean) {
    return TsTypes.BOOLEAN;
  }
  if (unwrapped instanceof z.ZodDate) {
    return TsTypes.DATE;
  }
  if (unwrapped instanceof z.ZodArray) {
    const elementType = unwrap(unwrapped._def.type as z.ZodTypeAny);
    if (elementType instanceof z.ZodString) {
      return TsTypes.STRING_ARRAY;
    }
    return undefined;
  }
  if (unwrapped instanceof z.ZodObject) {
    return { value: 'Record<string, unknown>', type: PropertiesTypes.OBJECT };
  }

  return undefined;
}

/**
 * Derives whether a field is mandatory directly from its zod schema node: `false` once an
 * `.optional()`/`.nullable()`/`.nullish()`/`.default()` wrapper is reached (a `.refine()`/`.transform()`
 * wrapper is transparent to this check), `true` otherwise. This is the "basic" value `getFieldConfigs()`
 * merges its `IZodFieldAnnotation.fieldConfig.isRequired` override on top of, so model annotations only
 * need to set `isRequired` when it should differ from the zod schema itself.
 */
export function isZodFieldRequired(schema: z.ZodTypeAny): boolean {
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable || schema instanceof z.ZodDefault) {
    return false;
  }
  if (schema instanceof z.ZodEffects) {
    return isZodFieldRequired(schema._def.schema as z.ZodTypeAny);
  }
  return true;
}

/**
 * Extracts the constraints zod itself already enforces - `required` (see `isZodFieldRequired`), and
 * `min`/`max` for a `ZodNumber` or `minLength`/`maxLength`/`pattern` for a `ZodString` - directly from
 * the schema node. This is the "basic" object `getFieldConfigs()` merges each
 * `IZodFieldAnnotation.fieldConfig.validation` entry on top of, so an entry only needs to state what zod
 * can't express (`errorMsgCode`, `valueType`, ...) and only needs to restate a constraint zod already
 * encodes when it should differ from the zod schema itself. `required` is only ever set to `true` here:
 * most entries aren't about required-ness, so there's no basic `false` to merge in for them.
 */
export function deriveZodFieldValidationConstraints(schema: z.ZodTypeAny): Partial<IValidationConfigInfo> {
  const constraints: Partial<IValidationConfigInfo> = {};
  if (isZodFieldRequired(schema)) {
    constraints.required = true;
  }

  const unwrapped = unwrap(schema);
  if (unwrapped instanceof z.ZodNumber) {
    for (const check of unwrapped._def.checks) {
      if (check.kind === 'min') {
        constraints.min = check.value;
      } else if (check.kind === 'max') {
        constraints.max = check.value;
      }
    }
  } else if (unwrapped instanceof z.ZodString) {
    for (const check of unwrapped._def.checks) {
      if (check.kind === 'min') {
        constraints.minLength = check.value;
      } else if (check.kind === 'max') {
        constraints.maxLength = check.value;
      } else if (check.kind === 'regex') {
        constraints.pattern = check.regex.source;
      }
    }
  }

  return constraints;
}

/**
 * Extracts a zod `.default(...)` value from a schema node, if any - the "basic" value
 * `getFieldConfigs()` merges `IZodFieldAnnotation.fieldConfig.default` on top of (same scalar-merge
 * pattern as `isZodFieldRequired`). Looks through `.optional()`/`.nullable()`/`.refine()`/`.transform()`
 * wrappers the same way `isZodFieldRequired` does, since `.default()` can sit underneath them. Only a
 * `string`/`number` default is returned, matching `IFieldConfigInfo.default`'s own type - anything else
 * (e.g. a default object/array) is left for the annotation to state explicitly, since it can't be
 * represented here.
 */
export function deriveZodFieldDefault(schema: z.ZodTypeAny): string | number | undefined {
  let current = schema;
  while (!(current instanceof z.ZodDefault)) {
    if (current instanceof z.ZodOptional || current instanceof z.ZodNullable) {
      current = current._def.innerType as z.ZodTypeAny;
    } else if (current instanceof z.ZodEffects) {
      current = current._def.schema as z.ZodTypeAny;
    } else {
      return undefined;
    }
  }

  const defaultValue: unknown = current._def.defaultValue();
  return typeof defaultValue === 'string' || typeof defaultValue === 'number' ? defaultValue : undefined;
}
