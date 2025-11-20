// src/components/AssignRouteManager.tsx
import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
// *** SAFETY: Using only standard icons to prevent import crashes ***
import { X, Check, User } from 'lucide-react';
import { Worker } from '../types';
import { getStorageItem, setStorageItem, STORAGE_KEYS } from '../lib/localStorage';
import { getAssignableRouteManagers, RouteManager } from '../lib/routeManagers';

interface AssignRouteManagerProps {
  worker: Worker;
  onClose: () => void;
  onUpdate: () => void;
}

const AssignRouteManager: React.FC<AssignRouteManagerProps> = ({
  worker,
  onClose,
  onUpdate,
}) => {
  const { consoleProfileId } = useParams();
  const [managers, setManagers] = useState<RouteManager[]>([]);
  
  // *** SAFETY: Handle case where routeManager might be legacy string or undefined ***
  const initialName = worker.routeManager && typeof worker.routeManager === 'object' 
    ? worker.routeManager.name 
    : '';
    
  const [selectedManagerName, setSelectedManagerName] = useState<string>(initialName);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load assignable managers for this console profile
  useEffect(() => {
    if (consoleProfileId) {
      try {
        const profileIdNum = parseInt(consoleProfileId, 10);
        if (!isNaN(profileIdNum)) {
          // Calls our newly safe function
          const loadedManagers = getAssignableRouteManagers(profileIdNum);
          setManagers(loadedManagers);
        }
      } catch (err) {
        console.error("Error loading managers:", err);
        // Fallback to at least showing Unassigned
        setManagers([{ name: 'Unassigned', initials: '' }]);
      }
    }
  }, [consoleProfileId]);

  const handleAssign = () => {
    if (!selectedManagerName || selectedManagerName === 'Unassigned') {
      handleUnassign();
      return;
    }

    const selectedManager = managers.find((m) => m.name === selectedManagerName);
    if (!selectedManager) {
      setError('Selected manager not found.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const workers = getStorageItem<Worker[]>(STORAGE_KEYS.CONSOLE_WORKERS, []);
      const updatedWorkers = workers.map((w) => {
        // Match by contractorId
        if (w.contractorId === worker.contractorId) {
          return {
            ...w,
            routeManager: selectedManager, 
          };
        }
        return w;
      });

      setStorageItem(STORAGE_KEYS.CONSOLE_WORKERS, updatedWorkers);
      onUpdate();
      onClose();
    } catch (err) {
      console.error('Error assigning route manager:', err);
      setError('Failed to save assignment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUnassign = () => {
    setIsSubmitting(true);
    setError(null);

    try {
      const workers = getStorageItem<Worker[]>(STORAGE_KEYS.CONSOLE_WORKERS, []);
      const updatedWorkers = workers.map((w) => {
        if (w.contractorId === worker.contractorId) {
          const newWorker = { ...w };
          delete newWorker.routeManager;
          return newWorker;
        }
        return w;
      });

      setStorageItem(STORAGE_KEYS.CONSOLE_WORKERS, updatedWorkers);
      onUpdate();
      onClose();
    } catch (err) {
      console.error('Error unassigning:', err);
      setError('Failed to unassign.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
      <div className="bg-gray-800 border border-gray-700 rounded-lg shadow-2xl w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-700 flex items-center justify-between bg-gray-800/50">
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <User className="text-cps-blue" size={20} />
            Assign Route Manager
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors p-1 hover:bg-gray-700 rounded-full"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          <div className="bg-gray-700/30 p-4 rounded-lg border border-gray-600/50">
            <p className="text-sm text-gray-400 mb-1">Assigning manager for:</p>
            <div className="font-medium text-white flex items-center gap-2 text-lg">
              <User size={18} className="text-gray-400" />
              {worker.firstName} {worker.lastName}
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-900/30 border border-red-700/50 rounded text-red-200 text-sm flex items-center gap-2">
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-3">
            <label className="block text-sm font-medium text-gray-300">
              Select Route Manager
            </label>
            {managers.length === 0 ? (
              <div className="p-4 text-center text-gray-500 bg-gray-900/50 rounded-lg border border-gray-700 border-dashed">
                No route managers available.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 max-h-60 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-gray-600">
                {managers.map((manager) => (
                  <button
                    key={manager.name}
                    onClick={() => setSelectedManagerName(manager.name)}
                    className={`flex items-center p-3 rounded-lg border transition-all text-left group ${
                      selectedManagerName === manager.name
                        ? 'bg-cps-blue/20 border-cps-blue ring-1 ring-cps-blue'
                        : 'bg-gray-700/50 border-gray-600 hover:border-gray-500 hover:bg-gray-700'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold mr-3 ${
                        selectedManagerName === manager.name
                          ? 'bg-cps-blue text-white'
                          : 'bg-gray-600 text-gray-300 group-hover:bg-gray-500'
                      }`}
                    >
                      {manager.initials}
                    </div>
                    <span
                      className={`font-medium ${
                        selectedManagerName === manager.name
                          ? 'text-white'
                          : 'text-gray-300'
                      }`}
                    >
                      {manager.name}
                    </span>
                    {selectedManagerName === manager.name && (
                      <Check size={16} className="ml-auto text-cps-blue" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-gray-900/50 border-t border-gray-700 flex justify-between items-center">
           {/* Only show Unassign if user currently has a manager */}
           {worker.routeManager ? (
            <button
              onClick={handleUnassign}
              disabled={isSubmitting}
              className="text-red-400 hover:text-red-300 text-sm font-medium px-3 py-2 rounded hover:bg-red-900/20 transition-colors"
            >
              Unassign
            </button>
          ) : (
             <div></div> 
          )}
          
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-300 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleAssign}
              disabled={isSubmitting || !selectedManagerName}
              className="px-6 py-2 text-sm font-medium bg-cps-blue hover:bg-blue-600 text-white rounded-lg shadow-lg shadow-blue-900/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AssignRouteManager;