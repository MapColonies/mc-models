import { z } from 'zod';
import { IDescribeTsType } from '../../layerMetadata';
import { IFieldConfigInfo } from '../decorators/fieldConfig/fieldConfig.decorator';
import { IGraphQLMapping } from '../decorators/graphQL/graphql.decorator';

/**
 * Per-field metadata attached to a key of a zod object shape.
 * Mirrors the `@fieldConfig`/`@graphql`/`@tsTypes` property decorators used on class-based models,
 * since those decorators cannot be applied to a zod shape's properties.
 */
export interface IZodFieldAnnotation {
  /**
   * `category` must always be set explicitly - it cannot be derived from the zod schema. `isRequired`
   * and `default` are merged on top of a basic value derived from the zod schema node itself (see
   * `isZodFieldRequired`/`deriveZodFieldDefault`) - set them here only to override that derived value.
   * Each `validation` entry is merged on top of the basic `required`/`min`/`max`/`minLength`/
   * `maxLength`/`pattern` constraints zod already encodes for this field (see
   * `deriveZodFieldValidationConstraints`) - an entry only needs `errorMsgCode` (and anything else zod
   * can't express); state a constraint here only to override the derived value.
   */
  fieldConfig?: IFieldConfigInfo;
  graphql?: IGraphQLMapping;
  /**
   * Overrides the ts-type mapping used for GraphQL generation.
   * Required for fields whose type cannot be inferred from the zod schema alone
   * (enums, nested object/class references, arrays of those, etc. - see `inferZodTsType`); when
   * omitted, the basic mapping `inferZodTsType` derives from the zod schema node is used instead.
   */
  tsType?: IDescribeTsType;
}

export type ZodFieldAnnotations<Shape extends z.ZodRawShape> = Partial<Record<keyof Shape, IZodFieldAnnotation>>;
