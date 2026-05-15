import { Link } from "@tanstack/react-router";

export function Header() {
    return (
        <header className="bg-white flex items-center justify-between rounded-3xl w-full max-w-7xl mx-auto absolute top-4 left-[50%] translate-x-[-50%] z-5 px-10 py-6">
            <nav>
                <ul className="flex items-center gap-6 font-medium">
                <li>
                    <Link to='/'>Shop</Link>
                </li>
                <li>
                    <Link to='/'>The Artisans</Link>
                </li>
                <li>
                    <Link to='/'>Journal</Link>
                </li>
                </ul>
            </nav>

            <Link to="/" className="text-5xl font-medium font-cormorant">
                Terra & Sol
            </Link>

            <nav>
            <ul className="flex items-center gap-6 font-medium">
                <li>
                    <Link to='/'>Search</Link>
                </li>
                <li>
                    <Link to='/'>Account</Link>
                </li>
                <li>
                    <Link to='/'>Cart</Link>
                </li>
                </ul>
            </nav>
        </header>
    )
}