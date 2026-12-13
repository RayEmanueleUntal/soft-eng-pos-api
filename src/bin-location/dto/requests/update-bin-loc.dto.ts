import { PartialType } from '@nestjs/swagger';
import { CreateBinLocDto } from './create-bin-loc.dto';

/**
 * Both fields are optional: send aisle_number, shelf_location, or both.
 * The aisle + shelf combination must stay unique.
 */
export class UpdateBinLocDto extends PartialType(CreateBinLocDto) {}
