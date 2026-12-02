import { z } from 'zod';
import { FieldCategory } from '../../../src/models/common/decorators/fieldConfig/fieldConfig.decorator';
import { createAnnotatedZodObject } from '../../../src/models/common/zod/extendedZodObject';
import { deriveZodFieldDefault, deriveZodFieldValidationConstraints } from '../../../src/models/common/zod/inferZodTsType';

describe('deriveZodFieldValidationConstraints', () => {
  it('derives required for a plain required field', () => {
    expect(deriveZodFieldValidationConstraints(z.string())).toEqual({ required: true });
  });

  it('omits required for an optional field', () => {
    expect(deriveZodFieldValidationConstraints(z.string().optional())).toEqual({});
  });

  it('derives min/max for a bounded number', () => {
    expect(deriveZodFieldValidationConstraints(z.number().min(0).max(1))).toEqual({ required: true, min: 0, max: 1 });
  });

  it('derives minLength/maxLength/pattern for a constrained string', () => {
    expect(
      deriveZodFieldValidationConstraints(
        z
          .string()
          .min(1)
          .max(10)
          .regex(/^[a-z]+$/)
      )
    ).toEqual({
      required: true,
      minLength: 1,
      maxLength: 10,
      pattern: '^[a-z]+$',
    });
  });

  it('sees through optional/default wrappers to the underlying constraints', () => {
    expect(deriveZodFieldValidationConstraints(z.number().min(0).max(1).optional())).toEqual({ min: 0, max: 1 });
  });
});

describe('deriveZodFieldDefault', () => {
  it('returns undefined when there is no default', () => {
    expect(deriveZodFieldDefault(z.string())).toBeUndefined();
  });

  it('extracts a string default', () => {
    expect(deriveZodFieldDefault(z.string().default('WGS84GEO'))).toBe('WGS84GEO');
  });

  it('extracts a number default through an optional wrapper', () => {
    expect(deriveZodFieldDefault(z.number().default(4326).optional())).toBe(4326);
  });

  it('ignores a non-string/number default', () => {
    expect(deriveZodFieldDefault(z.array(z.string()).default([]))).toBeUndefined();
  });
});

describe('AnnotatedZodObject#getFieldConfigs - validation/default propagation', () => {
  it('derives isRequired/default/validation from the zod schema when the annotation leaves them unset', () => {
    const schema = z.object({ srs: z.string().min(1).default('4326') });
    const model = createAnnotatedZodObject(schema, {
      srs: { fieldConfig: { category: FieldCategory.GEO_INFO, validation: [{ errorMsgCode: 'validation-field.srs.minLength' }] } },
    });

    expect(model.getFieldConfigs()).toEqual([
      {
        prop: 'srs',
        category: FieldCategory.GEO_INFO,
        isRequired: false,
        default: '4326',
        validation: [{ errorMsgCode: 'validation-field.srs.minLength', minLength: 1 }],
      },
    ]);
  });

  it('lets the annotation override a derived value', () => {
    const schema = z.object({ srs: z.string().default('4326') });
    const model = createAnnotatedZodObject(schema, {
      srs: {
        fieldConfig: {
          category: FieldCategory.GEO_INFO,
          default: 'WGS84GEO',
          validation: [{ errorMsgCode: 'validation-general.required', required: false }],
        },
      },
    });

    const [fieldConfig] = model.getFieldConfigs();
    expect(fieldConfig.default).toBe('WGS84GEO');
    expect(fieldConfig.validation).toEqual([{ errorMsgCode: 'validation-general.required', required: false }]);
  });

  it('leaves validation untouched when the annotation does not define any', () => {
    const schema = z.object({ srs: z.string().default('4326') });
    const model = createAnnotatedZodObject(schema, { srs: { fieldConfig: { category: FieldCategory.GEO_INFO } } });

    const [fieldConfig] = model.getFieldConfigs();
    expect(fieldConfig.validation).toBeUndefined();
    expect(fieldConfig.default).toBe('4326');
  });
});
