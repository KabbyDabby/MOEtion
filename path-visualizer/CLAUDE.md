# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is an FTC (FIRST Tech Challenge) Trajectory Editor - a React-based web application for designing and visualizing robot motion paths. The app allows users to create smooth quintic spline trajectories with motion constraints and real-time simulation playback.

## Development Commands

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production (TypeScript compilation + Vite build)
- `npm run lint` - Run ESLint on the codebase
- `npm run preview` - Preview production build locally

## Architecture Overview

### Core Libraries (`src/lib/`)

The trajectory mathematics and simulation logic is separated into focused modules:

- **`types.ts`** - Core type definitions (Vec2, Pose2, Segment, Path)
- **`math.ts`** - Mathematical utilities (vector operations, angle normalization)
- **`model.ts`** - Path data model and segment creation/management
- **`splines.ts`** - Quintic Hermite spline interpolation for smooth curves
- **`sim.ts`** - Motion profile generation and path sampling for simulation
- **`viewport.ts`** - 2D coordinate transformations (world ↔ canvas)
- **`tests.ts`** - Development test suite that runs automatically

### Main Application (`src/App.tsx`)

The main component orchestrates:
- Interactive canvas rendering with drag-and-drop path editing
- Real-time motion simulation with trapezoidal velocity profiles
- Parameter tuning for robot constraints (velocity, acceleration, weight)
- Segment management (MOVE segments with intermediates, TURN segments for rotation)

### Key Concepts

- **Segments**: Two types - "move" (translation with splines) and "turn" (in-place rotation)
- **Continuity**: Path segments are automatically linked (end of segment N = start of segment N+1)
- **Smoothing**: Adjustable spline tension parameter affects curve tightness
- **Motion Profiles**: Trapezoidal velocity profiles respect acceleration/deceleration limits

### Canvas Interaction

- Field visualization uses inches with range -72 to 72 (144" × 144" field)
- Ctrl+Click adds intermediate points to active segment
- Drag handles to reshape path geometry
- Real-time rendering of robot position during simulation playback

## File Organization

- React components live in `src/components/`
- Mathematical/simulation logic isolated in `src/lib/`
- Main application logic in `src/App.tsx`
- Standard Vite + React + TypeScript project structure