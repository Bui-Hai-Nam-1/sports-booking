import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { AppRole, Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { JwtAuthGuard } from '../modules/auth/guards/jwt-auth.guard';
import { CreateMaintenanceBlockDto } from './dto/maintenance.dto';
import { CreatePricingRuleDto } from './dto/pricing.dto';
import { UpdateCourtDto } from './dto/court.dto';
import { VenuesService } from './venues.service';
import { CreateCourtClosureRequestDto } from './dto/court-closure.dto';
import { ReviewCourtClosureDto } from './dto/review-court-closure.dto';
import { ProcessRefundDto } from './dto/process-refund.dto';

interface UserRequest extends Request {
  user: { id: string; role: AppRole };
}

interface OptionalUserRequest extends Request {
  user?: { id: string; role: AppRole };
}

@Controller('courts')



export class CourtsController {
  constructor(private readonly venues: VenuesService) {}
  @Get('admin/closure-requests')
  @Roles('ADMIN')
  @UseGuards(JwtAuthGuard, RolesGuard)
  listAdminClosureRequests(
    @Query('status') status?: 'PENDING' | 'APPROVED' | 'REJECTED',
  ) {
    return this.venues.listCourtClosureRequests(status);
  }
  @Patch(':courtId')
  @Roles('OWNER')
  @UseGuards(JwtAuthGuard, RolesGuard)
  update(
    @Req() request: UserRequest,
    @Param('courtId') courtId: string,
    @Body() dto: UpdateCourtDto,
  ) {
    return this.venues.updateCourt(request.user.id, courtId, dto);
  }


  @Get(':courtId/pricing')
  listPricing(@Param('courtId') courtId: string, @Req() request: OptionalUserRequest) {
    const ownerId = request.user?.role === 'OWNER' ? request.user.id : undefined;
    return this.venues.listPricingRules(courtId, ownerId);
  }

  @Post(':courtId/closure-requests')
@Roles('OWNER')
@UseGuards(JwtAuthGuard, RolesGuard)
createClosureRequest(
  @Req() request: UserRequest,
  @Param('courtId') courtId: string,
  @Body() dto: CreateCourtClosureRequestDto,
) {
  return this.venues.createCourtClosureRequest(
    request.user.id,
    courtId,
    dto,
  );
}

  @Post(':courtId/pricing')
  @Roles('OWNER')
  @UseGuards(JwtAuthGuard, RolesGuard)
  createPricing(
    @Req() request: UserRequest,
    @Param('courtId') courtId: string,
    @Body() dto: CreatePricingRuleDto,
  ) {
    return this.venues.createPricingRule(request.user.id, courtId, dto);
  }

  @Delete(':courtId/pricing/:ruleId')
  @Roles('OWNER')
  @UseGuards(JwtAuthGuard, RolesGuard)
  deletePricing(
    @Req() request: UserRequest,
    @Param('courtId') courtId: string,
    @Param('ruleId') ruleId: string,
  ) {
    return this.venues.deletePricingRule(request.user.id, courtId, ruleId);
  }

  @Get(':courtId/maintenance')
  listMaintenance(@Param('courtId') courtId: string, @Req() request: OptionalUserRequest) {
    const ownerId = request.user?.role === 'OWNER' ? request.user.id : undefined;
    return this.venues.listMaintenanceBlocks(courtId, ownerId);
  }

  @Post(':courtId/maintenance')
  @Roles('OWNER')
  @UseGuards(JwtAuthGuard, RolesGuard)
  createMaintenance(
    @Req() request: UserRequest,
    @Param('courtId') courtId: string,
    @Body() dto: CreateMaintenanceBlockDto,
  ) {
    return this.venues.createMaintenanceBlock(request.user.id, courtId, dto);
  }

  @Delete(':courtId/maintenance/:blockId')
  @Roles('OWNER')
  @UseGuards(JwtAuthGuard, RolesGuard)
  deleteMaintenance(
    @Req() request: UserRequest,
    @Param('courtId') courtId: string,
    @Param('blockId') blockId: string,
  ) {
    return this.venues.deleteMaintenanceBlock(request.user.id, courtId, blockId);
  }
  // Admin duyệt hoặc từ chối yêu cầu đóng sân
  @Patch('admin/closure-requests/:requestId/review')
  @Roles('ADMIN')
  @UseGuards(JwtAuthGuard, RolesGuard)
  reviewCourtClosureRequest(
    @Req() request: UserRequest,
    @Param('requestId') requestId: string,
    @Body() dto: ReviewCourtClosureDto,
  ) {
    return this.venues.reviewCourtClosureRequest(
      request.user.id,
      requestId,
      dto,
    );
  }
  // Admin xem danh sách yêu cầu hoàn tiền
@Get('admin/refunds')
@Roles('ADMIN')
@UseGuards(JwtAuthGuard, RolesGuard)
listAdminRefunds(
  @Query('status')
  status?: 'REQUESTED' | 'PROCESSING' | 'COMPLETED' | 'REJECTED',
) {
  return this.venues.listRefunds(status);
}
  @Patch('admin/refunds/:refundId/process')
@Roles('ADMIN')
@UseGuards(JwtAuthGuard, RolesGuard)
processAdminRefund(
  @Req() request: UserRequest,
  @Param('refundId') refundId: string,
  @Body() dto: ProcessRefundDto,
) {
  return this.venues.processRefund(
    request.user.id,
    refundId,
    dto,
  );
}
}
