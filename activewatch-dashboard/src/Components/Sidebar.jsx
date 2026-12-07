
import React, { useState } from "react";

import {
  NavLink,
  useNavigate
} from "react-router-dom";

import {
  LayoutDashboard,
  Users,
  Truck,
  MapPin,
  AlertTriangle,
  BarChart3,
  FileText,
  Settings,
  LogOut
} from "lucide-react";

import { signOut } from "firebase/auth";

import { auth } from "../firebase";

import "./Sidebar.css";


// =====================================================
// COMPANY ADMIN NAVIGATION
// =====================================================

const navigationGroups = [
  {
    title: "WORKSPACE",
    items: [
      {
        name: "Dashboard",
        path: "/company",
        icon: LayoutDashboard,
        end: true
      }
    ]
  },

  {
    title: "FLEET MANAGEMENT",
    items: [
      {
        name: "Drivers",
        path: "/company/drivers",
        icon: Users
      },
      {
        name: "Vehicles",
        path: "/company/vehicles",
        icon: Truck
      },
      {
        name: "Live Map",
        path: "/company/live-map",
        icon: MapPin
      },
      {
        name: "Incidents",
        path: "/company/incidents",
        icon: AlertTriangle
      }
    ]
  },

  {
    title: "INSIGHTS",
    items: [
      {
        name: "Analytics",
        path: "/company/analytics",
        icon: BarChart3
      },
      {
        name: "Reports",
        path: "/company/reports",
        icon: FileText
      }
    ]
  },

  {
    title: "PREFERENCES",
    items: [
      {
        name: "Settings",
        path: "/company/settings",
        icon: Settings
      }
    ]
  }
];


// =====================================================
// COMPANY ADMIN SIDEBAR
// =====================================================

function Sidebar() {

  const navigate = useNavigate();

  const [loggingOut, setLoggingOut] = useState(false);

  const [logoutError, setLogoutError] = useState("");

  // ===================================================
  // SIGN OUT
  // ===================================================

  const handleLogout = async () => {

    if (loggingOut) return;

    setLoggingOut(true);
    setLogoutError("");

    try {

      await signOut(auth);

      navigate("/company/login", {
        replace: true
      });

    } catch (error) {

      console.error("Company admin logout error:", error);

      setLogoutError(
        "Unable to sign out. Please try again."
      );

    } finally {

      setLoggingOut(false);

    }

  };


  // ===================================================
  // SIDEBAR INTERFACE
  // ===================================================

  return (

    <aside
      className="sidebar company-sidebar"
      aria-label="Company Admin sidebar"
    >

      {/* NAVIGATION */}

      <nav
        className="company-sidebar-nav"
        aria-label="Company Admin navigation"
      >

        {navigationGroups.map((group) => (

          <div
            className="company-sidebar-group"
            key={group.title}
            role="group"
            aria-label={group.title}
          >

            {group.items.map((item) => {

              const Icon = item.icon;

              return (

                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.end}
                  aria-label={item.name}
                  className={({ isActive }) =>
                    isActive
                      ? "company-nav-link active"
                      : "company-nav-link"
                  }
                >

                  <Icon
                    size={22}
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />

                  <span
                    className="company-sidebar-tooltip"
                    aria-hidden="true"
                  >
                    {item.name}
                  </span>

                </NavLink>

              );

            })}

          </div>

        ))}

      </nav>


      {/* SIDEBAR FOOTER */}

      <div className="company-sidebar-bottom">

        {logoutError && (

          <div
            className="company-sidebar-error"
            role="alert"
          >
            {logoutError}
          </div>

        )}

        <button
          type="button"
          className="company-sidebar-logout"
          onClick={handleLogout}
          disabled={loggingOut}
          aria-label="Sign Out"
        >

          <LogOut
            size={22}
            strokeWidth={1.9}
            aria-hidden="true"
          />

          <span
            className="company-sidebar-tooltip"
            aria-hidden="true"
          >

            {loggingOut
              ? "Signing Out..."
              : "Sign Out"}

          </span>

        </button>

      </div>

    </aside>

  );

}

export default Sidebar;
