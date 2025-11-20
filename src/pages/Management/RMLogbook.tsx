// src/pages/Management/RMLogbook.tsx
import React, { useState, useEffect } from 'react';
import {
  Users,
  Map,
  BookOpen,
  AlertCircle,
  Loader,
} from 'lucide-react';
import { getStorageItem, STORAGE_KEYS } from '../../lib/localStorage';
import { ManagementUser, UserPermissions, ConsoleProfile } from '../../types';

// Import Tab Components
import RMTeamTab from './components/RMTeamTab';
import RMRoutesTab from './components/RMRoutesTab';
import RMBookingsTab from './components/RMBookingsTab'; // <<< UNCOMMENTED

type ActiveTab = 'team' | 'routes' | 'bookings';

const RMLogbook: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('team');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Context Data
  const [currentUser, setCurrentUser] = useState<ManagementUser | null>(null);
  const [consoleProfileId, setConsoleProfileId] = useState<number | null>(null);

  useEffect(() => {
    const loadUserContext = () => {
      try {
        setLoading(true);
        // 1. Get Current Management User
        const user = getStorageItem<ManagementUser | null>(
          STORAGE_KEYS.ACTIVE_MANAGEMENT_USER,
          null
        );
        
        if (!user) {
          throw new Error('No active management user found.');
        }
        setCurrentUser(user);

        // 2. Get Permissions to find which Console they manage
        const allPermissions = getStorageItem<UserPermissions[]>(
          STORAGE_KEYS.USER_PERMISSIONS, 
          []
        );
        
        const userPerms = allPermissions.find(p => p.userId === user.userId);
        
        if (!userPerms || !userPerms.routeManagerForConsoleId) {
          throw new Error('You are not designated as a Route Manager for any Console Profile.');
        }

        setConsoleProfileId(userPerms.routeManagerForConsoleId);
        setError(null);
      } catch (err) {
        console.error("RMLogbook Load Error:", err);
        setError(err instanceof Error ? err.message : "Failed to load user context.");
      } finally {
        setLoading(false);
      }
    };

    loadUserContext();
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader className="w-8 h-8 text-cps-blue animate-spin" />
      </div>
    );
  }

  if (error || !currentUser || !consoleProfileId) {
    return (
      <div className="p-6">
        <div className="bg-red-900/20 border border-red-700/50 p-4 rounded-lg text-red-200 flex items-center gap-3">
          <AlertCircle size={24} />
          <div>
            <h3 className="font-bold">Access Error</h3>
            <p>{error || "Unable to determine Route Manager context."}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-gray-900">
      {/* Header & Tabs */}
      <div className="flex-none bg-gray-800 border-b border-gray-700 px-6 pt-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BookOpen className="text-cps-blue" /> 
            RM Logbook
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Managing as: <span className="text-white font-medium">{currentUser.name}</span>
          </p>
        </div>

        <div className="flex space-x-6">
          <button
            onClick={() => setActiveTab('team')}
            className={`pb-3 px-2 text-sm font-medium transition-colors border-b-2 flex items-center gap-2 ${
              activeTab === 'team'
                ? 'border-cps-blue text-white'
                : 'border-transparent text-gray-400 hover:text-gray-300 hover:border-gray-600'
            }`}
          >
            <Users size={18} />
            Team
          </button>
          <button
            onClick={() => setActiveTab('routes')}
            className={`pb-3 px-2 text-sm font-medium transition-colors border-b-2 flex items-center gap-2 ${
              activeTab === 'routes'
                ? 'border-cps-blue text-white'
                : 'border-transparent text-gray-400 hover:text-gray-300 hover:border-gray-600'
            }`}
          >
            <Map size={18} />
            Routes
          </button>
          <button
            onClick={() => setActiveTab('bookings')}
            className={`pb-3 px-2 text-sm font-medium transition-colors border-b-2 flex items-center gap-2 ${
              activeTab === 'bookings'
                ? 'border-cps-blue text-white'
                : 'border-transparent text-gray-400 hover:text-gray-300 hover:border-gray-600'
            }`}
          >
            <BookOpen size={18} />
            Bookings
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-hidden bg-gray-900 p-6">
        {activeTab === 'team' && (
          <RMTeamTab 
            managerName={currentUser.name} 
            consoleProfileId={consoleProfileId} 
          />
        )}
        {activeTab === 'routes' && (
          <RMRoutesTab 
            managerName={currentUser.name} 
            consoleProfileId={consoleProfileId} 
          />
        )}
        {activeTab === 'bookings' && (
           <RMBookingsTab 
             managerName={currentUser.name} 
             consoleProfileId={consoleProfileId} 
           />
        )}
      </div>
    </div>
  );
};

export default RMLogbook;