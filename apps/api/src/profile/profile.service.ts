import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { SOMALIA_REGIONS } from '@dukaamo/shared';
import type {
  AddressDto,
  AuthUser,
  LocalizationCatalogResponse,
  UserPreferenceDto,
  UserProfileResponse,
} from '@dukaamo/types';
import type { Address, User, UserPreference } from '@prisma/client';
import { normalizePhone } from '../auth/crypto.util';
import { PlatformService } from '../platform/platform.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateAddressDto, UpdateAddressDto, UpdateProfileDto } from './dto/profile.dto';

export type ProfileAuditMeta = {
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
};

const MAX_ADDRESSES_PER_USER = 20;

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platformService: PlatformService,
  ) {}

  getLocalizationCatalog(): LocalizationCatalogResponse {
    return {
      locales: ['en', 'so'],
      defaultLocale: 'en',
      defaultCurrency: 'USD',
      countryCode: 'SO',
      regions: [...SOMALIA_REGIONS].map((region) => ({
        code: region.code,
        nameEn: region.nameEn,
        nameSo: region.nameSo,
        cities: [...region.cities],
      })),
    };
  }

  private toAuthUser(user: User): AuthUser {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      accountType: user.accountType,
      status: user.status,
      locale: user.locale === 'so' ? 'so' : 'en',
      mfaEnabled: user.mfaEnabled,
      emailVerified: user.emailVerifiedAt !== null,
      phoneVerified: user.phoneVerifiedAt !== null,
      createdAt: user.createdAt.toISOString(),
    };
  }

  private toPreferenceDto(pref: UserPreference | null, fallbackLocale: string): UserPreferenceDto {
    const locale = (pref?.preferredLocale ?? fallbackLocale) === 'so' ? 'so' : 'en';
    return {
      preferredLocale: locale,
      preferredCurrency: 'USD',
      preferredRegion: pref?.preferredRegion ?? null,
      preferredCity: pref?.preferredCity ?? null,
      emailOrderUpdates: pref?.emailOrderUpdates ?? true,
      smsOrderUpdates: pref?.smsOrderUpdates ?? true,
      marketingOptIn: pref?.marketingOptIn ?? false,
    };
  }

  private toAddressDto(address: Address): AddressDto {
    return {
      id: address.id,
      label: address.label,
      recipientName: address.recipientName,
      phone: address.phone,
      countryCode: address.countryCode,
      region: address.region,
      city: address.city,
      district: address.district,
      streetAddress: address.streetAddress,
      landmark: address.landmark,
      postalCode: address.postalCode,
      isDefault: address.isDefault,
      createdAt: address.createdAt.toISOString(),
      updatedAt: address.updatedAt.toISOString(),
    };
  }

  async getProfile(userId: string): Promise<UserProfileResponse> {
    const [user, pref] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.prisma.userPreference.findUnique({ where: { userId } }),
    ]);

    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User profile was not found' });
    }

    return {
      user: this.toAuthUser(user),
      preferences: this.toPreferenceDto(pref, user.locale),
    };
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
    meta: ProfileAuditMeta,
  ): Promise<UserProfileResponse> {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User profile was not found' });
    }

    const nextLocale = dto.locale ?? (existing.locale === 'so' ? 'so' : 'en');

    const [updatedUser, updatedPref] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
          ...(dto.locale !== undefined ? { locale: dto.locale } : {}),
        },
      }),
      this.prisma.userPreference.upsert({
        where: { userId },
        update: {
          ...(dto.locale !== undefined ? { preferredLocale: dto.locale } : {}),
          ...(dto.preferredRegion !== undefined ? { preferredRegion: dto.preferredRegion?.trim() || null } : {}),
          ...(dto.preferredCity !== undefined ? { preferredCity: dto.preferredCity?.trim() || null } : {}),
          ...(dto.emailOrderUpdates !== undefined ? { emailOrderUpdates: dto.emailOrderUpdates } : {}),
          ...(dto.smsOrderUpdates !== undefined ? { smsOrderUpdates: dto.smsOrderUpdates } : {}),
          ...(dto.marketingOptIn !== undefined ? { marketingOptIn: dto.marketingOptIn } : {}),
        },
        create: {
          userId,
          preferredLocale: nextLocale,
          preferredCurrency: 'USD',
          preferredRegion: dto.preferredRegion?.trim() || null,
          preferredCity: dto.preferredCity?.trim() || null,
          emailOrderUpdates: dto.emailOrderUpdates ?? true,
          smsOrderUpdates: dto.smsOrderUpdates ?? true,
          marketingOptIn: dto.marketingOptIn ?? false,
        },
      }),
    ]);

    await this.platformService
      .recordAuditLog({
        actorId: userId,
        actorRole: existing.accountType,
        action: 'PROFILE_UPDATED',
        resource: 'users',
        resourceId: userId,
        afterState: {
          fullName: updatedUser.fullName,
          locale: updatedPref.preferredLocale,
          preferredRegion: updatedPref.preferredRegion,
          preferredCity: updatedPref.preferredCity,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      })
      .catch(() => undefined);

    return {
      user: this.toAuthUser(updatedUser),
      preferences: this.toPreferenceDto(updatedPref, updatedUser.locale),
    };
  }

  async listAddresses(userId: string): Promise<AddressDto[]> {
    const rows = await this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((row) => this.toAddressDto(row));
  }

  async createAddress(userId: string, dto: CreateAddressDto): Promise<AddressDto> {
    const existingCount = await this.prisma.address.count({ where: { userId } });
    if (existingCount >= MAX_ADDRESSES_PER_USER) {
      throw new BadRequestException({
        code: 'ADDRESS_LIMIT_REACHED',
        message: `Maximum of ${MAX_ADDRESSES_PER_USER} saved addresses allowed`,
      });
    }

    const shouldBeDefault = dto.isDefault === true || existingCount === 0;
    const normalizedPhone = normalizePhone(dto.phone);

    const created = await this.prisma.$transaction(async (tx) => {
      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          label: dto.label.trim(),
          recipientName: dto.recipientName.trim(),
          phone: normalizedPhone,
          countryCode: 'SO',
          region: dto.region.trim(),
          city: dto.city.trim(),
          district: dto.district?.trim() || null,
          streetAddress: dto.streetAddress.trim(),
          landmark: dto.landmark?.trim() || null,
          postalCode: dto.postalCode?.trim() || null,
          isDefault: shouldBeDefault,
        },
      });
    });

    return this.toAddressDto(created);
  }

  async updateAddress(
    userId: string,
    addressId: string,
    dto: UpdateAddressDto,
  ): Promise<AddressDto> {
    const existing = await this.prisma.address.findFirst({
      where: { id: addressId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'ADDRESS_NOT_FOUND',
        message: 'Delivery address was not found',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault === true) {
        await tx.address.updateMany({
          where: { userId, isDefault: true, id: { not: addressId } },
          data: { isDefault: false },
        });
      }

      return tx.address.update({
        where: { id: addressId },
        data: {
          ...(dto.label !== undefined ? { label: dto.label.trim() } : {}),
          ...(dto.recipientName !== undefined ? { recipientName: dto.recipientName.trim() } : {}),
          ...(dto.phone !== undefined ? { phone: normalizePhone(dto.phone) } : {}),
          ...(dto.region !== undefined ? { region: dto.region.trim() } : {}),
          ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
          ...(dto.district !== undefined ? { district: dto.district.trim() || null } : {}),
          ...(dto.streetAddress !== undefined ? { streetAddress: dto.streetAddress.trim() } : {}),
          ...(dto.landmark !== undefined ? { landmark: dto.landmark.trim() || null } : {}),
          ...(dto.postalCode !== undefined ? { postalCode: dto.postalCode.trim() || null } : {}),
          ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
        },
      });
    });

    return this.toAddressDto(updated);
  }

  async setDefaultAddress(userId: string, addressId: string): Promise<AddressDto> {
    const existing = await this.prisma.address.findFirst({
      where: { id: addressId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'ADDRESS_NOT_FOUND',
        message: 'Delivery address was not found',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
      return tx.address.update({
        where: { id: addressId },
        data: { isDefault: true },
      });
    });

    return this.toAddressDto(updated);
  }

  async deleteAddress(userId: string, addressId: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.address.findFirst({
      where: { id: addressId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'ADDRESS_NOT_FOUND',
        message: 'Delivery address was not found',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { id: addressId } });
      if (existing.isDefault) {
        const nextCandidate = await tx.address.findFirst({
          where: { userId },
          orderBy: { createdAt: 'desc' },
        });
        if (nextCandidate) {
          await tx.address.update({
            where: { id: nextCandidate.id },
            data: { isDefault: true },
          });
        }
      }
    });

    return { deleted: true };
  }
}
