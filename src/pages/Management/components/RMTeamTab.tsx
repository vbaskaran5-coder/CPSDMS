// src/pages/Management/components/RMTeamTab.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';
import ContractorJobs from './ContractorJobs'; // <<< UPDATED IMPORT (Local)
import {
  getStorageItem,
  STORAGE_KEYS,
  getSeasonConfigById, 
} from '../../../lib/localStorage';
import {
  ConsoleProfile,
  Worker,
  Cart,
  MasterBooking,
  PayoutLogicSettings,
} from '../../../types';
import { defaultPayoutLogicSettings } from '../../../lib/hardcodedData';

interface TeamMember {
  id: string;
  firstName: string;
  lastName: string;
  number: string;
  phone: string;
  steps: number;
  averagePrice: number;
  gasSteps: number; 
  equivalent: number;
  assignedRoutes: string[];
  cartId?: number | null;
  allBookings: MasterBooking[]; // <<< NEW: Hold bookings for child component
}

interface TeamCart {
  id: number;
  members: TeamMember[];
  steps: number;
  averagePrice: number;
  gasSteps: number; 
  equivalent: number;
  assignedRoutes: string[];
}

interface RMTeamTabProps {
  managerName: string;
  consoleProfileId: number;
}

const RMTeamTab: React.FC<RMTeamTabProps> = ({ managerName, consoleProfileId }) => {
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [teamCarts, setTeamCarts] = useState<TeamCart[]>([]);
  const [isTeamSeason, setIsTeamSeason] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);

  const loadTeamData = useCallback(() => {
    try {
      setLoading(true);
      setError(null);

      // 1. Get Console Profile
      const consoleProfiles = getStorageItem<ConsoleProfile[]>(
        STORAGE_KEYS.CONSOLE_PROFILES,
        []
      );
      const consoleProfile = consoleProfiles.find(p => p.id === consoleProfileId);
      
      if (!consoleProfile) {
        throw new Error('Console Profile not found.');
      }

      // 2. Find Active Season Config
      const activeSeasonId = consoleProfile.activeSeasonHardcodedId;
      const hcSeason = getSeasonConfigById(activeSeasonId);
      
      if (!hcSeason || !hcSeason.storageKey) {
        throw new Error('Active season configuration not found.');
      }

      const configuredSeason = consoleProfile.seasons.find(
        (cs) => cs.hardcodedId === activeSeasonId
      );
      const payoutLogic = configuredSeason?.payoutLogic || defaultPayoutLogicSettings;
      const isTeam = hcSeason.type === 'Team';
      setIsTeamSeason(isTeam);

      // 3. Load Data
      const actualStorageKey = STORAGE_KEYS[hcSeason.storageKey];
      const allBookings: MasterBooking[] = getStorageItem(actualStorageKey, []);
      const allWorkers: Worker[] = getStorageItem(STORAGE_KEYS.CONSOLE_WORKERS, []);
      const routeAssignments = getStorageItem(STORAGE_KEYS.ROUTE_ASSIGNMENTS, {});

      const getNetSalesForBooking = (booking: MasterBooking, logic: PayoutLogicSettings): number => {
        if (booking.isContract) {
          const price = parseFloat(booking.Price || '0') || 0;
          return (price / (1 + logic.taxRate / 100)) * 0.5;
        }
        const price = parseFloat(booking.Price || '0') || 0;
        let methodKey = 'Custom';
        const paymentMethod = (booking['Payment Method'] || '').toLowerCase();

        if (booking.Prepaid === 'x') methodKey = 'Prepaid';
        else if (paymentMethod.includes('cash')) methodKey = 'Cash';
        else if (paymentMethod.includes('cheque')) methodKey = 'Cheque';
        else if (paymentMethod.includes('transfer')) methodKey = 'E-Transfer';
        else if (paymentMethod.includes('credit')) methodKey = 'Credit Card';
        else if (paymentMethod.includes('billed')) methodKey = 'Billed';
        else if (paymentMethod.includes('ios')) methodKey = 'IOS';

        const methodSettings = logic.paymentMethodPercentages[methodKey];
        if (!methodSettings) return price / (1 + logic.taxRate / 100);
        let val = price * (methodSettings.percentage / 100);
        if (methodSettings.applyTaxes) val /= 1 + logic.taxRate / 100;
        return val;
      };

      // 4. Process Stats
      if (isTeam) {
        const allCarts = getStorageItem<Cart[]>(STORAGE_KEYS.CONSOLE_CARTS, []);
        const assignedCarts = allCarts.filter(
          (c) => c.routeManager?.name.toLowerCase() === managerName.toLowerCase()
        );

        const cartsData: TeamCart[] = assignedCarts.map((cart) => {
          const membersInCart = allWorkers.filter((w) => w.cartId === cart.id);

          const memberDetails: TeamMember[] = membersInCart.map((worker) => {
            const assignedRoutes = Object.entries(routeAssignments)
              .filter(([_, cId]) => cId === worker.contractorId)
              .map(([route]) => route);

            // Filter ALL bookings for this worker (for the child component)
            const workerBookings = allBookings.filter(b => 
               b['Contractor Number'] === worker.contractorId || 
               (b['Route Number'] && routeAssignments[b['Route Number']] === worker.contractorId)
            );

            const completedBookings = workerBookings.filter(b => b['Completed'] === 'x');
            const steps = completedBookings.length;
            const totalGross = completedBookings.reduce(
              (sum, b) => sum + (parseFloat(b['Price'] || '0') || 0), 0
            );
            let totalNet = completedBookings.reduce(
              (sum, b) => sum + getNetSalesForBooking(b, payoutLogic), 0
            );
            totalNet *= 1 - (payoutLogic.productCost || 0) / 100;

            return {
              id: worker.contractorId,
              firstName: worker.firstName,
              lastName: worker.lastName,
              number: worker.contractorId,
              phone: worker.cellPhone || worker.homePhone || 'No phone',
              steps,
              averagePrice: steps > 0 ? totalGross / steps : 0,
              gasSteps: 0,
              equivalent: totalNet > 0 ? totalNet / 25 : 0,
              assignedRoutes,
              cartId: worker.cartId,
              allBookings: workerBookings // Pass specific list
            };
          });

          return {
            id: cart.id,
            members: memberDetails,
            steps: memberDetails.reduce((sum, m) => sum + m.steps, 0),
            averagePrice: memberDetails.reduce((sum, m) => sum + m.steps, 0) > 0 
              ? memberDetails.reduce((sum, m) => sum + (m.averagePrice * m.steps), 0) / memberDetails.reduce((sum, m) => sum + m.steps, 0) 
              : 0,
            gasSteps: 0,
            equivalent: memberDetails.reduce((sum, m) => sum + m.equivalent, 0),
            assignedRoutes: [...new Set(memberDetails.flatMap((m) => m.assignedRoutes))],
          };
        });

        setTeamCarts(cartsData.sort((a, b) => a.id - b.id));
        setTeamMembers([]);
      } else {
        const members: TeamMember[] = allWorkers
          .filter(
            (w) => w.routeManager?.name.toLowerCase() === managerName.toLowerCase()
          )
          .map((worker) => {
            const assignedRoutes = Object.entries(routeAssignments)
              .filter(([_, cId]) => cId === worker.contractorId)
              .map(([route]) => route);

            const workerBookings = allBookings.filter(b => 
               b['Contractor Number'] === worker.contractorId || 
               (b['Route Number'] && routeAssignments[b['Route Number']] === worker.contractorId)
            );

            const completedBookings = workerBookings.filter(b => b['Completed'] === 'x');
            const steps = completedBookings.length;
            const totalGross = completedBookings.reduce(
              (sum, b) => sum + (parseFloat(b['Price'] || '0') || 0), 0
            );
            const totalNet = completedBookings.reduce(
              (sum, b) => sum + getNetSalesForBooking(b, payoutLogic), 0
            );

            return {
              id: worker.contractorId,
              firstName: worker.firstName,
              lastName: worker.lastName,
              number: worker.contractorId,
              phone: worker.cellPhone || worker.homePhone || 'No phone',
              steps,
              averagePrice: steps > 0 ? totalGross / steps : 0,
              gasSteps: 0,
              equivalent: totalNet > 0 ? totalNet / 25 : 0,
              assignedRoutes,
              cartId: worker.cartId,
              allBookings: workerBookings
            };
          });
        setTeamMembers(members);
        setTeamCarts([]);
      }
    } catch (err) {
      console.error('Error loading RM Team data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load team data');
    } finally {
      setLoading(false);
    }
  }, [managerName, consoleProfileId]);

  useEffect(() => {
    loadTeamData();
    const handleStorageUpdate = (event: any) => {
      if (event.detail?.key) loadTeamData();
    };
    window.addEventListener('storageUpdated', handleStorageUpdate);
    return () => window.removeEventListener('storageUpdated', handleStorageUpdate);
  }, [loadTeamData]);

  const toggleItem = (itemId: string) => {
    setExpandedItem(expandedItem === itemId ? null : itemId);
  };

  if (loading) return <div className="text-center text-cps-blue animate-pulse mt-8">Loading Team...</div>;
  if (error) return <div className="text-red-400 text-center mt-8">{error}</div>;

  return (
    <div className="space-y-3 animate-fade-in max-w-4xl mx-auto">
      {(isTeamSeason ? teamCarts.length > 0 : teamMembers.length > 0) ? (
        isTeamSeason ? (
          teamCarts.map((cart) => (
            <div key={cart.id} className="bg-gray-800 rounded-lg p-3 border border-gray-700">
              <button onClick={() => toggleItem(`cart-${cart.id}`)} className="w-full text-left">
                <div className="flex items-center justify-between">
                  <div className="w-1/4">
                    <h3 className="text-sm font-medium text-white">Cart #{cart.id}</h3>
                    <p className="text-xs text-gray-400 truncate">
                      {cart.members.map((m) => m.firstName).join(', ')}
                    </p>
                  </div>
                  <div className="w-1/4">
                    {cart.assignedRoutes.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {cart.assignedRoutes.map(r => (
                            <span key={r} className="text-[10px] bg-cps-blue text-white px-1.5 py-0.5 rounded">{r}</span>
                          ))}
                        </div>
                    )}
                  </div>
                  <div className="w-1/2 flex justify-end gap-4 text-right">
                    <div><span className="text-xs text-gray-400">Steps</span><div className="text-sm text-white">{cart.steps}</div></div>
                    <div><span className="text-xs text-gray-400">Avg</span><div className="text-sm text-white">${cart.averagePrice.toFixed(2)}</div></div>
                    <div><span className="text-xs text-gray-400">EQ</span><div className="text-sm text-white">{cart.equivalent.toFixed(2)}</div></div>
                    {expandedItem === `cart-${cart.id}` ? <ChevronUp size={16} className="text-gray-400 mt-2" /> : <ChevronDown size={16} className="text-gray-400 mt-2" />}
                  </div>
                </div>
              </button>
              {expandedItem === `cart-${cart.id}` && (
                <div className="mt-3 pl-4 border-l-2 border-gray-700 space-y-2">
                  {cart.members.map((member) => (
                    <ContractorJobs key={member.id} bookings={member.allBookings} />
                  ))}
                </div>
              )}
            </div>
          ))
        ) : (
          teamMembers.map((member) => (
            <div key={member.id} className="bg-gray-800 rounded-lg p-3 border border-gray-700">
              <button onClick={() => toggleItem(member.id)} className="w-full text-left">
                <div className="flex items-center justify-between">
                  <div className="w-1/4">
                    <h3 className="text-sm font-medium text-white">{member.firstName} {member.lastName}</h3>
                    <p className="text-xs text-gray-400">{member.phone}</p>
                  </div>
                  <div className="w-1/4">
                     {member.assignedRoutes.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {member.assignedRoutes.map(r => (
                            <span key={r} className="text-[10px] bg-cps-blue text-white px-1.5 py-0.5 rounded">{r}</span>
                          ))}
                        </div>
                    )}
                  </div>
                  <div className="w-1/2 flex justify-end gap-4 text-right">
                    <div><span className="text-xs text-gray-400">Steps</span><div className="text-sm text-white">{member.steps}</div></div>
                    <div><span className="text-xs text-gray-400">Avg</span><div className="text-sm text-white">${member.averagePrice.toFixed(2)}</div></div>
                    <div><span className="text-xs text-gray-400">EQ</span><div className="text-sm text-white">{member.equivalent.toFixed(2)}</div></div>
                    {expandedItem === member.id ? <ChevronUp size={16} className="text-gray-400 mt-2" /> : <ChevronDown size={16} className="text-gray-400 mt-2" />}
                  </div>
                </div>
              </button>
              {expandedItem === member.id && (
                <div className="mt-3">
                   <ContractorJobs bookings={member.allBookings} />
                </div>
              )}
            </div>
          ))
        )
      ) : (
        <div className="text-center text-gray-500 py-12 bg-gray-800/50 rounded-lg">
          No team members assigned for the active season.
        </div>
      )}
    </div>
  );
};

export default RMTeamTab;