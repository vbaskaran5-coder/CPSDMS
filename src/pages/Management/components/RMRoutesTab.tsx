// src/pages/Management/components/RMRoutesTab.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { AlertCircle, X } from 'lucide-react';
import {
  getStorageItem,
  setStorageItem,
  STORAGE_KEYS,
  getSeasonConfigById,
} from '../../../lib/localStorage';
import {
  ensureEastTerritoryStructureFetched,
} from '../../../lib/dataSyncService';
import { MasterBooking, ConsoleProfile, Worker, MasterBooking as BookingType } from '../../../types';

interface Route {
  routeNumber: string;
  totalBookings: number;
  prepaidBookings: number;
  totalValue: number;
  assignedTo: string | null;
  status: 'in-progress' | 'completed';
}

interface Contractor {
  id: string;
  firstName: string;
  lastName: string;
  assignedRoutes: string[];
}

interface RMRoutesTabProps {
  managerName: string;
  consoleProfileId: number;
}

const RMRoutesTab: React.FC<RMRoutesTabProps> = ({ managerName, consoleProfileId }) => {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // 1. Get Route/Map Assignments
      const mapAssignments = getStorageItem(STORAGE_KEYS.MAP_ASSIGNMENTS, {});
      const managerAssignedKeys = new Set<string>();
      
      Object.entries(mapAssignments).forEach(([key, assignment]) => {
        if (!assignment || typeof assignment !== 'object') return;
        const manager = assignment as { manager?: { name?: string } };
        if (manager.manager?.name?.toLowerCase() === managerName.toLowerCase()) {
          managerAssignedKeys.add(key);
        }
      });

      // 2. Fetch Territory Structure to expand Maps into Routes
      const structure = await ensureEastTerritoryStructureFetched();
      const allMapsInStructure = new Set<string>();
      Object.values(structure).forEach((maps) =>
        Object.keys(maps).forEach((map) => allMapsInStructure.add(map))
      );

      const routeSet = new Set<string>();
      managerAssignedKeys.forEach((key) => {
        if (allMapsInStructure.has(key)) {
          const groupName = Object.keys(structure).find((g) => structure[g][key]);
          if (groupName) {
            const routesInMap = structure[groupName][key] || [];
            routesInMap.forEach((route) => routeSet.add(route));
          }
        } else {
          routeSet.add(key);
        }
      });

      // 3. Load Active Season Bookings
      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = profiles.find(p => p.id === consoleProfileId);
      if (!profile || !profile.activeSeasonHardcodedId) throw new Error('Active season not configured.');
      
      const hcSeason = getSeasonConfigById(profile.activeSeasonHardcodedId);
      if (!hcSeason || !hcSeason.storageKey) throw new Error('Invalid season config.');

      const actualStorageKey = STORAGE_KEYS[hcSeason.storageKey];
      const allBookings: MasterBooking[] = getStorageItem(actualStorageKey, []);

      // 4. Filter relevant bookings
      const relevantBookings = allBookings.filter(
        (b) => b['Route Number'] && routeSet.has(b['Route Number'])
      );

      // 5. Calculate Route Stats
      const routeAssignments = getStorageItem(STORAGE_KEYS.ROUTE_ASSIGNMENTS, {});
      
      const routesData: Route[] = Array.from(routeSet).map((routeNumber) => {
        const routeBookings = relevantBookings.filter(b => b['Route Number'] === routeNumber);
        const completed = routeBookings.filter(b => b['Completed'] === 'x');
        const prepaid = routeBookings.filter(b => b['Prepaid'] === 'x');
        const totalValue = routeBookings.reduce((sum, b) => sum + (parseFloat(b['Price'] || '0') || 0), 0);

        return {
          routeNumber,
          totalBookings: routeBookings.length,
          prepaidBookings: prepaid.length,
          totalValue,
          assignedTo: routeAssignments[routeNumber] || null,
          status: (routeBookings.length > 0 && completed.length === routeBookings.length) ? 'completed' : 'in-progress'
        };
      });

      routesData.sort((a, b) => {
        if (!a.assignedTo && b.assignedTo) return -1;
        if (a.assignedTo && !b.assignedTo) return 1;
        return b.totalValue - a.totalValue;
      });

      // 6. Load Available Contractors (Workers assigned to this RM)
      const workers = getStorageItem<Worker[]>(STORAGE_KEYS.CONSOLE_WORKERS, []);
      const myWorkers = workers.filter(
        w => w.routeManager?.name.toLowerCase() === managerName.toLowerCase()
      );

      const availableContractors = myWorkers.map(worker => {
        const assignedRoutes = Object.entries(routeAssignments)
          .filter(([_, cId]) => cId === worker.contractorId)
          .map(([route]) => route);
        
        return {
          id: worker.contractorId,
          firstName: worker.firstName,
          lastName: worker.lastName,
          assignedRoutes
        };
      });

      setRoutes(routesData);
      setContractors(availableContractors);

    } catch (err) {
      console.error('Error loading routes:', err);
      setError(err instanceof Error ? err.message : 'Failed to load routes.');
    } finally {
      setLoading(false);
    }
  }, [managerName, consoleProfileId]);

  useEffect(() => {
    loadData();
    const handleUpdate = (e: any) => { if (e.detail?.key) loadData(); };
    window.addEventListener('storageUpdated', handleUpdate);
    return () => window.removeEventListener('storageUpdated', handleUpdate);
  }, [loadData]);

  const assignContractor = (routeNumber: string, contractorId: string | null) => {
    try {
      // Update Assignment Map
      const assignments = getStorageItem(STORAGE_KEYS.ROUTE_ASSIGNMENTS, {});
      if (contractorId) assignments[routeNumber] = contractorId;
      else delete assignments[routeNumber];
      setStorageItem(STORAGE_KEYS.ROUTE_ASSIGNMENTS, assignments);

      // Update Actual Bookings
      const profiles = getStorageItem<ConsoleProfile[]>(STORAGE_KEYS.CONSOLE_PROFILES, []);
      const profile = profiles.find(p => p.id === consoleProfileId);
      const hcSeason = getSeasonConfigById(profile?.activeSeasonHardcodedId);
      
      if (hcSeason?.storageKey) {
         const key = STORAGE_KEYS[hcSeason.storageKey];
         const bookings = getStorageItem<MasterBooking[]>(key, []);
         const updated = bookings.map(b => {
           if (b['Route Number'] === routeNumber) {
             return { ...b, 'Contractor Number': contractorId || undefined };
           }
           return b;
         });
         setStorageItem(key, updated);
      }
      setSelectedRoute(null);
    } catch (e) {
      console.error("Assignment Error", e);
      setError("Failed to assign route.");
    }
  };

  const getContractorInitials = (id: string | null) => {
    if (!id) return '';
    const c = contractors.find(x => x.id === id);
    if (!c) return '?';
    return `${c.firstName[0] || ''}${c.lastName[0] || ''}`;
  };

  if (loading) return <div className="text-center text-cps-blue animate-pulse mt-8">Loading Routes...</div>;
  if (error) return <div className="text-red-400 text-center mt-8">{error}</div>;

  const unassigned = routes.filter(r => !r.assignedTo);
  const assigned = routes.filter(r => r.assignedTo);

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-4 flex justify-between items-end">
         <h2 className="text-lg font-bold text-white">Route Assignments ({routes.length})</h2>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {unassigned.map(route => (
          <div 
            key={route.routeNumber}
            onClick={() => setSelectedRoute(route.routeNumber)}
            className="bg-gray-800 p-3 rounded-lg cursor-pointer hover:bg-gray-700 border border-gray-700"
          >
            <div className="flex justify-between items-center mb-2">
               <span className="font-bold text-white text-sm">{route.routeNumber}</span>
               <div className="w-6 h-6 rounded-full bg-gray-700 text-gray-500 flex items-center justify-center text-xs">?</div>
            </div>
            <div className="flex justify-between text-xs text-gray-400">
               <span className="text-cps-blue">{route.totalBookings} jobs</span>
               <span className="text-cps-yellow">${route.totalValue.toFixed(0)}</span>
            </div>
          </div>
        ))}

        {assigned.map(route => (
           <div 
            key={route.routeNumber}
            onClick={() => setSelectedRoute(route.routeNumber)}
            className="bg-gray-800 p-3 rounded-lg cursor-pointer hover:bg-gray-700 border border-cps-blue/30"
          >
            <div className="flex justify-between items-center mb-2">
               <span className="font-bold text-white text-sm">{route.routeNumber}</span>
               <div className="w-6 h-6 rounded-full bg-cps-blue text-white flex items-center justify-center text-xs font-bold">
                 {getContractorInitials(route.assignedTo)}
               </div>
            </div>
            <div className="flex justify-between text-xs text-gray-400">
               <span className="text-cps-blue">{route.totalBookings} jobs</span>
               <span className="text-cps-yellow">${route.totalValue.toFixed(0)}</span>
            </div>
          </div>
        ))}
      </div>
      
      {routes.length === 0 && <div className="text-gray-500 text-center py-10">No routes found in your assigned maps.</div>}

      {selectedRoute && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-lg p-4 w-full max-w-sm">
             <div className="flex justify-between items-center mb-4">
               <h3 className="text-lg font-bold text-white">Assign {selectedRoute}</h3>
               <button onClick={() => setSelectedRoute(null)}><X className="text-gray-400" /></button>
             </div>
             <div className="max-h-64 overflow-y-auto space-y-1">
                <button onClick={() => assignContractor(selectedRoute, null)} className="w-full text-left px-4 py-2 text-red-300 hover:bg-gray-700 rounded">Unassign</button>
                {contractors.map(c => (
                  <button 
                    key={c.id}
                    onClick={() => assignContractor(selectedRoute, c.id)}
                    className="w-full text-left px-4 py-2 text-gray-200 hover:bg-gray-700 rounded flex justify-between"
                  >
                    <span>{c.firstName} {c.lastName}</span>
                    {c.assignedRoutes.length > 0 && <span className="text-xs text-gray-500">{c.assignedRoutes.length} routes</span>}
                  </button>
                ))}
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RMRoutesTab;