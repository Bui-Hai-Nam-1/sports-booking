
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  PayloadTooLargeException,
  Post,
  Put,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Request } from "express";
import { createReadStream, existsSync } from "node:fs";
import { basename, join } from "node:path";

import { Roles, AppRole } from "../common/auth/roles.decorator";
import { RolesGuard } from "../common/auth/roles.guard";
import { JwtAuthGuard } from "../modules/auth/guards/jwt-auth.guard";

import { CreateCourtDto, UpdateCourtDto } from "./dto/court.dto";
import { CreateMaintenanceBlockDto } from "./dto/maintenance.dto";
import { CreatePricingRuleDto } from "./dto/pricing.dto";
import {
  CreateVenueDto,
  SetOpeningHoursDto,
  UpdateVenueDto,
} from "./dto/venue.dto";
import { VenueApprovalDto } from "./dto/venue-approval.dto";

import {
  acceptVenueMedia,
  MAX_IMAGE_SIZE_BYTES,
  MAX_UPLOAD_SIZE_BYTES,
  mediaContentType,
  removeUploadedFile,
  uploadDirectory,
  venueMediaStorage,
} from "./media-upload";

import { VenuesService } from "./venues.service";

interface UserRequest extends Request {
  user: {
    id: string;
    role: AppRole;
  };
}

interface OptionalUserRequest extends Request {
  user?: {
    id: string;
    role: AppRole;
  };
}

@Controller("venues")
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  // =========================
  // VENUE
  // =========================

  @Get()
  listPublic() {
    return this.venues.listPublicVenues();
  }

  @Get("mine")
  @Roles("CUSTOMER", "OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  listMine(@Req() request: UserRequest) {
    return this.venues.listOwnerVenues(request.user.id);
  }

  @Get("pending")
  @Roles("ADMIN")
  @UseGuards(JwtAuthGuard, RolesGuard)
  listPending() {
    return this.venues.listPendingVenues();
  }

  @Post()
  @Roles("CUSTOMER", "OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  create(
    @Req() request: UserRequest,
    @Body() dto: CreateVenueDto,
  ) {
    return this.venues.createVenue(request.user.id, dto);
  }

  @Post("media")
  @Roles("CUSTOMER", "OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(
    FileInterceptor("file", {
      storage: venueMediaStorage,
      fileFilter: acceptVenueMedia,
      limits: {
        fileSize: MAX_UPLOAD_SIZE_BYTES,
      },
    }),
  )
  uploadMedia(
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new BadRequestException(
        "Select an image or video to upload",
      );
    }

    if (
      file.mimetype.startsWith("image/") &&
      file.size > MAX_IMAGE_SIZE_BYTES
    ) {
      removeUploadedFile(file.path);

      throw new PayloadTooLargeException(
        "Images must be 10 MB or smaller",
      );
    }

    return {
      url: `/api/venues/media/${file.filename}`,
      mediaType: file.mimetype.startsWith("image/")
        ? "image"
        : "video",
    };
  }

  @Get("media/:filename")
  @Header(
    "Cache-Control",
    "public, max-age=31536000, immutable",
  )
  @Header("X-Content-Type-Options", "nosniff")
  getMedia(@Param("filename") filename: string) {
    const safeFilename = basename(filename);
    const filePath = join(uploadDirectory, safeFilename);

    if (
      safeFilename !== filename ||
      !existsSync(filePath)
    ) {
      throw new BadRequestException("Media file not found");
    }

    return new StreamableFile(
      createReadStream(filePath),
      {
        type: mediaContentType(safeFilename),
        disposition: `inline; filename="${safeFilename}"`,
      },
    );
  }

  @Patch(":venueId/approval")
  @Roles("ADMIN")
  @UseGuards(JwtAuthGuard, RolesGuard)
  approve(
    @Param("venueId") venueId: string,
    @Body() dto: VenueApprovalDto,
  ) {
    return this.venues.setApproval(venueId, dto);
  }

  @Patch(":venueId")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  update(
    @Req() request: UserRequest,
    @Param("venueId") venueId: string,
    @Body() dto: UpdateVenueDto,
  ) {
    return this.venues.updateVenue(
      request.user.id,
      venueId,
      dto,
    );
  }

  @Delete(":venueId")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  deactivate(
    @Req() request: UserRequest,
    @Param("venueId") venueId: string,
  ) {
    return this.venues.deactivateVenue(
      request.user.id,
      venueId,
    );
  }

  // =========================
  // COURTS
  // =========================

  // Endpoint quản lý riêng của chủ sân.
  // Đặt trước endpoint public để dễ theo dõi route.
  @Get(":venueId/courts/manage")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  listCourtsForManagement(
    @Req() request: UserRequest,
    @Param("venueId") venueId: string,
  ) {
    return this.venues.listCourtsForManagement(
      venueId,
      request.user.id,
    );
  }

  // Danh sách sân công khai.
  @Get(":venueId/courts")
  listCourts(@Param("venueId") venueId: string) {
    return this.venues.listVenueCourts(venueId);
  }

  @Post(":venueId/courts")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  createCourt(
    @Req() request: UserRequest,
    @Param("venueId") venueId: string,
    @Body() dto: CreateCourtDto,
  ) {
    return this.venues.createCourt(
      request.user.id,
      venueId,
      dto,
    );
  }

  @Patch("courts/:courtId")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  updateCourt(
    @Req() request: UserRequest,
    @Param("courtId") courtId: string,
    @Body() dto: UpdateCourtDto,
  ) {
    return this.venues.updateCourt(
      request.user.id,
      courtId,
      dto,
    );
  }


  // =========================
  // PRICING RULES
  // =========================

  @Get("courts/:courtId/pricing-rules")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  listPricingRules(
    @Req() request: UserRequest,
    @Param("courtId") courtId: string,
  ) {
    return this.venues.listPricingRules(
      courtId,
      request.user.id,
    );
  }

  @Post("courts/:courtId/pricing-rules")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  createPricingRule(
    @Req() request: UserRequest,
    @Param("courtId") courtId: string,
    @Body() dto: CreatePricingRuleDto,
  ) {
    return this.venues.createPricingRule(
      request.user.id,
      courtId,
      dto,
    );
  }

  @Delete("courts/:courtId/pricing-rules/:ruleId")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  deletePricingRule(
    @Req() request: UserRequest,
    @Param("courtId") courtId: string,
    @Param("ruleId") ruleId: string,
  ) {
    return this.venues.deletePricingRule(
      request.user.id,
      courtId,
      ruleId,
    );
  }

  // =========================
  // MAINTENANCE BLOCKS
  // =========================

  @Get("courts/:courtId/maintenance")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  listMaintenanceBlocks(
    @Req() request: UserRequest,
    @Param("courtId") courtId: string,
  ) {
    return this.venues.listMaintenanceBlocks(
      courtId,
      request.user.id,
    );
  }

  @Post("courts/:courtId/maintenance")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  createMaintenanceBlock(
    @Req() request: UserRequest,
    @Param("courtId") courtId: string,
    @Body() dto: CreateMaintenanceBlockDto,
  ) {
    return this.venues.createMaintenanceBlock(
      request.user.id,
      courtId,
      dto,
    );
  }

  @Delete("courts/:courtId/maintenance/:blockId")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  deleteMaintenanceBlock(
    @Req() request: UserRequest,
    @Param("courtId") courtId: string,
    @Param("blockId") blockId: string,
  ) {
    return this.venues.deleteMaintenanceBlock(
      request.user.id,
      courtId,
      blockId,
    );
  }

  // =========================
  // OPENING HOURS
  // =========================

  @Get(":venueId/opening-hours")
  getOpeningHours(
    @Param("venueId") venueId: string,
    @Req() request: OptionalUserRequest,
  ) {
    const ownerId =
      request.user?.role === "OWNER"
        ? request.user.id
        : undefined;

    return this.venues.getOpeningHours(
      venueId,
      ownerId,
    );
  }

  @Put(":venueId/opening-hours")
  @Roles("OWNER")
  @UseGuards(JwtAuthGuard, RolesGuard)
  setOpeningHours(
    @Req() request: UserRequest,
    @Param("venueId") venueId: string,
    @Body() dto: SetOpeningHoursDto,
  ) {
    return this.venues.replaceOpeningHours(
      request.user.id,
      venueId,
      dto.hours,
    );
  }
}
